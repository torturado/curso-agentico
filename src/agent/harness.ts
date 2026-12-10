import { parseArguments, toObservation, validateArguments } from './tool-runtime'
import type { RegisteredTool } from './tool-runtime'
import type {
  AssistantMessage,
  ChatMessage,
  ModelResponse,
  ToolCall,
  ToolMessage,
  ToolSchema,
  UserMessage,
} from './types'

/**
 * Each flag is a decision a harness author makes. Turning one off reproduces a
 * real class of agent bug so the learner can watch what it breaks.
 */
export type HarnessConfig = {
  /** Model calls allowed per user turn; null means no limit. */
  maxSteps: number | null
  validateArguments: boolean
  catchToolErrors: boolean
  appendToolResults: boolean
  /** Keep earlier turns when the user sends a new message. */
  keepConversation: boolean
}

export const correctHarness: HarnessConfig = {
  maxSteps: 6,
  validateArguments: true,
  catchToolErrors: true,
  appendToolResults: true,
  keepConversation: true,
}

export type Session = {
  system: string
  /** One entry per user turn. The harness runs its loop once per turn. */
  userTurns: Array<string>
  tools: Array<RegisteredTool>
  model: (messages: Array<ChatMessage>, tools: Array<ToolSchema>) => ModelResponse
}

export type ToolOutcome =
  | { kind: 'ok'; observation: string }
  | { kind: 'invalid'; errors: Array<string>; observation: string }
  | { kind: 'unknown-tool'; observation: string }
  | { kind: 'caught-error'; error: string; observation: string }
  | { kind: 'uncaught-error'; error: string }

export type RunStatus = 'completed' | 'max_steps' | 'crashed' | 'rejected' | 'runaway'

export type HarnessEvent =
  | { kind: 'user'; turn: number; message: UserMessage; resetHistory: boolean }
  | { kind: 'request'; turn: number; step: number; messages: Array<ChatMessage> }
  | { kind: 'api-error'; turn: number; step: number; message: string }
  | { kind: 'response'; turn: number; step: number; response: ModelResponse }
  | { kind: 'tool'; turn: number; step: number; call: ToolCall; outcome: ToolOutcome }
  | { kind: 'append'; turn: number; step: number; message: ToolMessage }
  | { kind: 'discard'; turn: number; step: number; call: ToolCall }
  | { kind: 'turn-end'; turn: number; step: number; status: RunStatus; answer: string | null }

/**
 * The simulator stops a run with no max_steps after this many model calls.
 * A real harness would keep going, spending tokens, until something external
 * killed it.
 */
export const RUNAWAY_CAP = 20

/**
 * Mirrors the check OpenAI-compatible APIs run on every request: each assistant
 * tool call must be answered by a tool message carrying its id before the
 * conversation continues. Returns the ids left unanswered.
 */
export function unansweredToolCalls(messages: Array<ChatMessage>): Array<string> {
  const pending = new Set<string>()
  const missing: Array<string> = []
  for (const message of messages) {
    if (message.role === 'tool') {
      pending.delete(message.tool_call_id)
      continue
    }
    missing.push(...pending)
    pending.clear()
    if (message.role === 'assistant') {
      for (const call of message.tool_calls ?? []) {
        pending.add(call.id)
      }
    }
  }
  // A transcript that ends on unanswered tool calls is rejected too.
  missing.push(...pending)
  return missing
}

function executeTool(config: HarnessConfig, tools: Array<RegisteredTool>, call: ToolCall): ToolOutcome {
  const tool = tools.find((candidate) => candidate.schema.function.name === call.function.name)
  if (!tool) {
    return {
      kind: 'unknown-tool',
      observation: `Error: la herramienta "${call.function.name}" no existe. Herramientas disponibles: ${tools
        .map((candidate) => candidate.schema.function.name)
        .join(', ')}.`,
    }
  }
  const parsed = parseArguments(call)
  if (!parsed.ok) {
    return {
      kind: 'invalid',
      errors: [parsed.error],
      observation: `Error: ${parsed.error}. Vuelve a llamar a la herramienta con JSON válido.`,
    }
  }
  if (config.validateArguments) {
    const validation = validateArguments(tool.schema, parsed.args)
    if (!validation.ok) {
      return {
        kind: 'invalid',
        errors: validation.errors,
        observation: `Error: argumentos no válidos para ${call.function.name}: ${validation.errors.join('; ')}. Corrige los argumentos y vuelve a llamar a la herramienta.`,
      }
    }
  }
  try {
    return { kind: 'ok', observation: toObservation(tool.run(parsed.args)) }
  } catch (error) {
    const description = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    if (!config.catchToolErrors) {
      return { kind: 'uncaught-error', error: description }
    }
    return {
      kind: 'caught-error',
      error: description,
      observation: `Error al ejecutar ${call.function.name}: ${description}`,
    }
  }
}

/**
 * Runs a whole session deterministically and returns every event in order.
 * The model and tools are pure functions, so the same config always produces
 * the same trace.
 */
export function simulateSession(config: HarnessConfig, session: Session): Array<HarnessEvent> {
  const events: Array<HarnessEvent> = []
  const schemas = session.tools.map((tool) => tool.schema)
  let history: Array<ChatMessage> = [{ role: 'system', content: session.system }]

  for (const [turn, content] of session.userTurns.entries()) {
    const resetHistory = !config.keepConversation && turn > 0
    if (resetHistory) {
      history = [{ role: 'system', content: session.system }]
    }
    const userMessage: UserMessage = { role: 'user', content }
    history.push(userMessage)
    events.push({ kind: 'user', turn, message: userMessage, resetHistory })

    for (let step = 1; ; step += 1) {
      if (config.maxSteps !== null && step > config.maxSteps) {
        events.push({ kind: 'turn-end', turn, step: step - 1, status: 'max_steps', answer: null })
        break
      }
      if (config.maxSteps === null && step > RUNAWAY_CAP) {
        events.push({ kind: 'turn-end', turn, step: step - 1, status: 'runaway', answer: null })
        break
      }

      const sent = structuredClone(history)
      events.push({ kind: 'request', turn, step, messages: sent })

      const missing = unansweredToolCalls(sent)
      if (missing.length > 0) {
        events.push(
          {
            kind: 'api-error',
            turn,
            step,
            message: `400 Bad Request: el mensaje del asistente con tool_calls debe ir seguido de mensajes "tool" que respondan a cada tool_call_id. Sin respuesta: ${missing.join(', ')}.`,
          },
          { kind: 'turn-end', turn, step, status: 'rejected', answer: null },
        )
        return events
      }

      const response = session.model(sent, schemas)
      events.push({ kind: 'response', turn, step, response })
      const assistant: AssistantMessage = structuredClone(response.message)
      history.push(assistant)

      const calls = assistant.tool_calls ?? []
      if (calls.length === 0) {
        events.push({ kind: 'turn-end', turn, step, status: 'completed', answer: assistant.content })
        break
      }

      for (const call of calls) {
        const outcome = executeTool(config, session.tools, call)
        events.push({ kind: 'tool', turn, step, call, outcome })
        if (outcome.kind === 'uncaught-error') {
          events.push({ kind: 'turn-end', turn, step, status: 'crashed', answer: null })
          return events
        }
        if (config.appendToolResults) {
          const toolMessage: ToolMessage = { role: 'tool', tool_call_id: call.id, content: outcome.observation }
          history.push(toolMessage)
          events.push({ kind: 'append', turn, step, message: toolMessage })
        } else {
          events.push({ kind: 'discard', turn, step, call })
        }
      }
    }
    const last = events.at(-1)
    if (last?.kind === 'turn-end' && last.status !== 'completed') {
      return events
    }
  }
  return events
}
