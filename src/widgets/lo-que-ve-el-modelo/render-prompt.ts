import { Template } from '@huggingface/jinja'
import { isJsonObject } from '@/agent/types'
import type {
  AssistantMessage,
  JsonObject,
  Role,
  SystemMessage,
  ToolMessage,
  ToolSchema,
  UserMessage,
} from '@/agent/types'
import { QWEN38_CHAT_TEMPLATE } from './qwen38-chat-template'

/**
 * An assistant message as Qwen's model card sends it back: the Chat Completions
 * shape plus `reasoning_content`, the thinking the model produced on that step.
 */
export type AssistantTurn = AssistantMessage & { reasoning_content?: string }
export type ConversationMessage = SystemMessage | UserMessage | AssistantTurn | ToolMessage

export type ReasoningEffort = 'xhigh' | 'medium' | 'low'

/** The template variables the explorer lets the learner change. */
export type TemplateOptions = {
  includeTools: boolean
  enableThinking: boolean
  reasoningEffort: ReasoningEffort
  addGenerationPrompt: boolean
}

// Parsed once: @huggingface/jinja understands the file as published, including the
// `{% generation %}` tags, which it drops without changing the rendered text.
const template = new Template(QWEN38_CHAT_TEMPLATE)

function parsedArguments(text: string): JsonObject {
  try {
    const value: unknown = JSON.parse(text)
    return isJsonObject(value) ? value : {}
  } catch {
    return {}
  }
}

/**
 * The template iterates `arguments` with `|items`, so it needs an object, not the
 * JSON string of the wire format. vLLM parses it the same way before rendering
 * (`_postprocess_messages` in vllm/renderers/chat_utils/chat_message.py).
 */
export function toTemplateMessages(messages: ReadonlyArray<ConversationMessage>): Array<JsonObject> {
  return messages.map((message): JsonObject => {
    if (message.role !== 'assistant') {
      return { ...message }
    }
    const turn: JsonObject = { role: 'assistant', content: message.content }
    if (message.reasoning_content !== undefined) {
      turn['reasoning_content'] = message.reasoning_content
    }
    if (message.tool_calls) {
      turn['tool_calls'] = message.tool_calls.map((call): JsonObject => ({
        id: call.id,
        type: call.type,
        function: { name: call.function.name, arguments: parsedArguments(call.function.arguments) },
      }))
    }
    return turn
  })
}

type TemplateContext = {
  messages: Array<JsonObject>
  tools?: ReadonlyArray<ToolSchema>
  add_generation_prompt: boolean
  enable_thinking: boolean
  reasoning_effort: ReasoningEffort
}

/** The exact text Qwen3.8-27B receives for these messages, rendered by its own template. */
export function renderPrompt(
  messages: ReadonlyArray<ConversationMessage>,
  tools: ReadonlyArray<ToolSchema>,
  options: TemplateOptions,
): string {
  const context: TemplateContext = {
    messages: toTemplateMessages(messages),
    add_generation_prompt: options.addGenerationPrompt,
    enable_thinking: options.enableThinking,
    reasoning_effort: options.reasoningEffort,
  }
  if (options.includeTools) {
    context.tools = tools
  }
  return template.render(context)
}

/**
 * Strings that Qwen3.8's tokenizer turns into a single token. `<|im_start|>` and
 * `<|im_end|>` are marked special; the other six are added tokens. All eight
 * have their own id in tokenizer_config.json.
 */
export const CONTROL_TOKENS = [
  '<|im_start|>',
  '<|im_end|>',
  '<think>',
  '</think>',
  '<tool_call>',
  '</tool_call>',
  '<tool_response>',
  '</tool_response>',
] as const

const CONTROL_PATTERN = /<\|im_start\|>|<\|im_end\|>|<\/?think>|<\/?tool_call>|<\/?tool_response>/g

export type PromptPart =
  | 'reasoning-instruction'
  | 'tool-definitions'
  | 'system'
  | 'user'
  | 'reasoning'
  | 'assistant'
  | 'tool-call'
  | 'tool-result'
  | 'generation-prompt'

export type PromptPiece = {
  text: string
  /** The message role this text belongs to, used for colour only. */
  role: Role
  part: PromptPart
  /** True when the piece is one of CONTROL_TOKENS. */
  control: boolean
}

const SYSTEM_OPEN = '<|im_start|>system\n'
const TOOLS_START = '# Tools\n\n'
const TOOLS_END = '</IMPORTANT>'
const EFFORT_START = 'Reasoning effort is set to'

type Region = { start: number; end: number; part: PromptPart }

/**
 * The template writes the reasoning instruction and the tool block into the
 * system turn, ahead of the deployer's own prompt. Returns their spans, which
 * the splitter labels by position rather than by control token: the tool block
 * itself contains `<tool_call>` tokens as part of its format example.
 */
function systemRegions(prompt: string): Array<Region> {
  if (!prompt.startsWith(SYSTEM_OPEN)) {
    return []
  }
  const turnEnd = prompt.indexOf('<|im_end|>')
  if (turnEnd === -1) {
    return []
  }
  const regions: Array<Region> = []
  const bodyStart = SYSTEM_OPEN.length
  if (prompt.startsWith(EFFORT_START, bodyStart)) {
    const blank = prompt.indexOf('\n\n', bodyStart)
    const end = blank === -1 || blank > turnEnd ? turnEnd : blank + 2
    regions.push({ start: bodyStart, end, part: 'reasoning-instruction' })
  }
  const toolsStart = prompt.indexOf(TOOLS_START, bodyStart)
  const toolsEnd = prompt.indexOf(TOOLS_END, bodyStart)
  if (toolsStart !== -1 && toolsEnd !== -1 && toolsEnd < turnEnd) {
    regions.push({ start: toolsStart, end: toolsEnd + TOOLS_END.length, part: 'tool-definitions' })
  }
  return regions
}

type Turn = { role: Role; pieces: Array<PromptPiece>; closed: boolean }

/**
 * Splits a rendered Qwen prompt into pieces tagged with role and part. The
 * pieces concatenate back to exactly the input string.
 */
export function splitPrompt(prompt: string): Array<PromptPiece> {
  const regions = systemRegions(prompt)
  const controls = new Map<number, string>()
  const cuts = new Set<number>([0, prompt.length])
  for (const match of prompt.matchAll(CONTROL_PATTERN)) {
    controls.set(match.index, match[0])
    cuts.add(match.index)
    cuts.add(match.index + match[0].length)
  }
  for (const region of regions) {
    cuts.add(region.start)
    cuts.add(region.end)
  }
  const sorted = [...cuts].toSorted((a, b) => a - b)

  const turns: Array<Turn> = []
  const loose: Array<PromptPiece> = []
  let turn: Turn | null = null
  let inner: 'reasoning' | 'tool-call' | 'tool-result' | null = null

  for (let index = 0; index + 1 < sorted.length; index += 1) {
    const start = sorted[index] ?? 0
    const end = sorted[index + 1] ?? prompt.length
    const text = prompt.slice(start, end)
    const token = controls.get(start)
    const control = token !== undefined
    if (token === '<|im_start|>') {
      const roleName = /^(system|user|assistant)/.exec(prompt.slice(end))?.[1]
      const role: Role = roleName === 'system' || roleName === 'assistant' ? roleName : 'user'
      turn = { role, pieces: [], closed: false }
      turns.push(turn)
      inner = null
    }
    if (!turn) {
      loose.push({ text, role: 'system', part: 'system', control })
      continue
    }
    if (turn.role === 'system') {
      const region = regions.find((candidate) => start >= candidate.start && end <= candidate.end)
      turn.pieces.push({ text, role: 'system', part: region?.part ?? 'system', control })
    } else {
      if (token === '<think>') {
        inner = 'reasoning'
      } else if (token === '<tool_call>') {
        inner = 'tool-call'
      } else if (token === '<tool_response>') {
        inner = 'tool-result'
      }
      const role: Role = inner === 'tool-result' ? 'tool' : turn.role
      const part: PromptPart = inner ?? (turn.role === 'user' ? 'user' : 'assistant')
      turn.pieces.push({ text, role, part, control })
      if (token === '</think>' || token === '</tool_call>' || token === '</tool_response>') {
        inner = null
      }
    }
    if (token === '<|im_end|>') {
      turn.closed = true
    }
  }

  const last = turns.at(-1)
  if (last && !last.closed && last.role === 'assistant') {
    last.pieces = last.pieces.map((piece) => ({ ...piece, part: 'generation-prompt' }))
  }
  return [...loose, ...turns.flatMap((each) => each.pieces)]
}

/**
 * Approximate Qwen token count: o200k_base for the text, one token for each
 * control token (o200k_base would split `<|im_start|>` into six pieces).
 */
export function countPieceTokens(piece: PromptPiece, countText: (text: string) => number): number {
  return piece.control ? 1 : countText(piece.text)
}
