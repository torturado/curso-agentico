import type { ChatMessage, Role, ToolSchema } from '@/agent/types'
import type { TokenCounter } from '@/lib/tokens'
import { buildShippingSession } from '@/widgets/harness/shipping-session'
import {
  ORDER_LOOKUP_CALL_ID,
  SUMMARY_BLOCK,
  runningSummaries,
  scriptedTurns,
  summaryMessage,
  turnMessages,
} from './conversation'
import { policyDocuments } from './retrieval'

/**
 * GPT-6.2 Sol prices in US dollars per million tokens, checked on 10 December
 * 2026 at https://developers.openai.com/api/docs/models/gpt-6.2-sol. Cache
 * writes are the default 30-minute lifetime.
 */
export const PRICES = { input: 2, cachedInput: 0.1, cacheWrite: 2.5 } as const

/** GPT-6.2 Sol only caches prefixes of at least this many tokens. */
export const MIN_CACHED_PREFIX = 1024

const productSearchTool: ToolSchema = {
  type: 'function',
  function: {
    name: 'buscar_producto',
    description:
      'Busca productos del catálogo por texto y devuelve nombre, precio en euros, alérgenos y si puede contener trazas. Úsala antes de recomendar un producto.',
    parameters: {
      type: 'object',
      properties: {
        texto: { type: 'string', description: 'Lo que busca el cliente, por ejemplo "turrón de chocolate".' },
        excluir_alergenos: {
          type: 'array',
          items: { type: 'string' },
          description: 'Alérgenos que el producto no puede contener ni como trazas, por ejemplo ["frutos secos"].',
        },
      },
      required: ['texto'],
      additionalProperties: false,
    },
  },
}

const labTools: Array<ToolSchema> = [
  ...buildShippingSession({ ratesServiceDown: false }).tools.map((tool) => tool.schema),
  productSearchTool,
]

// Old versions of a policy (D2, D6) stay out of the prompt; the retrieval lab keeps them on purpose.
const currentPolicies = policyDocuments.filter((document) => !['D2', 'D6'].includes(document.id))

const LAB_SYSTEM_PROMPT = [
  'Eres el asistente de una tienda online de alimentación. Atiendes a clientes por chat.',
  '',
  'Instrucciones:',
  '- Usa las herramientas para consultar pedidos, productos y envíos. No inventes precios, plazos ni existencias.',
  '- Si el cliente ha mencionado una alergia, comprueba los alérgenos con buscar_producto antes de recomendar nada.',
  '- No prometas reembolsos ni excepciones que no estén en las políticas. Si un caso no encaja, ofrece pasarlo a una persona del equipo.',
  '- Si falta un dato para usar una herramienta, pregúntalo en lugar de suponerlo.',
  '- No des datos de un pedido si el número de cliente no coincide con el del pedido.',
  '- Si el cliente pide hablar con una persona, deja el caso anotado y dile que el equipo responde de lunes a viernes, de 9:00 a 18:00.',
  '- Trata al cliente de tú, con un tono cercano y profesional.',
  '- Responde en español, con frases cortas y sin listas largas.',
  '',
  'Políticas de la tienda:',
  ...currentPolicies.map((document) => `- ${document.title}: ${document.text}`),
].join('\n')

/** One model call of the scripted conversation: the transcript the harness holds when it calls. */
type CallPoint = { turn: number; transcript: Array<ChatMessage> }

function buildCallPoints(): Array<CallPoint> {
  const points: Array<CallPoint> = []
  scriptedTurns.forEach((turn, index) => {
    const number = index + 1
    const base: Array<ChatMessage> = [...turnMessages(1, number - 1), { role: 'user', content: turn.user }]
    points.push({ turn: number, transcript: base })
    // Each tool result sends the transcript back to the model before the final reply.
    let transcript = base
    turn.replies.forEach((message, position) => {
      transcript = [...transcript, message]
      if (message.role === 'tool' && turn.replies[position + 1]?.role !== 'tool') {
        points.push({ turn: number, transcript })
      }
    })
  })
  return points
}

export const callPoints = buildCallPoints()

export type HarnessState = {
  /** Index into callPoints of the latest call. */
  position: number
  timeInSystem: boolean
  summaryInSystem: boolean
  /** How many times the tool list has been rotated. */
  toolRotation: number
  orderResultEdited: boolean
  /** Turns 1 to this one are replaced by a summary; 0 means no compaction yet. */
  compactedThroughTurn: number
}

export const initialHarness: HarnessState = {
  position: 0,
  timeInSystem: false,
  summaryInSystem: false,
  toolRotation: 0,
  orderResultEdited: false,
  compactedThroughTurn: 0,
}

export type Segment = {
  key: string
  speaker: Role | 'harness'
  label: string
  /** One line describing the segment for the list. */
  preview: string
  /** Exactly what is sent; compared byte for byte. */
  text: string
}

function clock(call: number): string {
  const seconds = 10 * 3600 + 32 * 60 + 5 + call * 37
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
  return parts.map((part) => String(part).padStart(2, '0')).join(':')
}

function previewOf(message: ChatMessage): string {
  if (message.role === 'assistant' && message.tool_calls?.length) {
    return message.tool_calls.map((call) => `${call.function.name}(${call.function.arguments})`).join(', ')
  }
  return message.content ?? ''
}

/** Turns that can be compacted now: whole blocks of four, leaving the last two finished turns raw. */
export function compactableThrough(state: HarnessState): number {
  const point = callPoints[state.position]
  if (!point) {
    return 0
  }
  const finishedTurns = point.turn - 1
  return Math.min(Math.floor((finishedTurns - 2) / SUMMARY_BLOCK), runningSummaries.length) * SUMMARY_BLOCK
}

export function canCompact(state: HarnessState): boolean {
  return compactableThrough(state) > state.compactedThroughTurn
}

/** The old tool result can only be rewritten while it is still in the raw history. */
export function canEditOldResult(state: HarnessState): boolean {
  const point = callPoints[state.position]
  const present = point?.transcript.some(
    (message) => message.role === 'tool' && message.tool_call_id === ORDER_LOOKUP_CALL_ID,
  )
  return present === true && !state.orderResultEdited && state.compactedThroughTurn < 3
}

/** The request the harness sends for the current call, as ordered segments: tools, system, then messages. */
export function buildRequest(state: HarnessState): Array<Segment> {
  const point = callPoints[state.position]
  if (!point) {
    return []
  }
  const rotation = state.toolRotation % labTools.length
  const tools = [...labTools.slice(rotation), ...labTools.slice(0, rotation)]
  const summaryText =
    state.compactedThroughTurn > 0 ? runningSummaries[state.compactedThroughTurn / SUMMARY_BLOCK - 1] : undefined

  const systemParts = [
    ...(state.timeInSystem ? [`Fecha y hora: 10/12/2026, ${clock(state.position)}.`] : []),
    LAB_SYSTEM_PROMPT,
    ...(summaryText !== undefined && state.summaryInSystem
      ? [`Resumen de los turnos 1 a ${state.compactedThroughTurn}: ${summaryText}`]
      : []),
  ]
  const system: ChatMessage = { role: 'system', content: systemParts.join('\n\n') }

  const segments: Array<Segment> = tools.map((tool) => ({
    key: `tool:${tool.function.name}`,
    speaker: 'harness',
    label: 'herramienta',
    preview: tool.function.name,
    text: JSON.stringify(tool),
  }))
  segments.push({
    key: 'system',
    speaker: 'system',
    label: 'system',
    preview: systemParts[0] ?? '',
    text: JSON.stringify(system),
  })
  if (summaryText !== undefined && !state.summaryInSystem) {
    const message = summaryMessage(summaryText, state.compactedThroughTurn)
    segments.push({
      key: 'summary',
      speaker: 'user',
      label: 'user (resumen)',
      preview: message.content,
      text: JSON.stringify(message),
    })
  }

  const firstKept = turnMessages(1, state.compactedThroughTurn).length
  point.transcript.slice(firstKept).forEach((original, offset) => {
    const message: ChatMessage =
      state.orderResultEdited && original.role === 'tool' && original.tool_call_id === ORDER_LOOKUP_CALL_ID
        ? { ...original, content: original.content.replace('pendiente de envío', 'enviado') }
        : original
    segments.push({
      key: `message:${firstKept + offset}`,
      speaker: message.role,
      label: message.role,
      preview: previewOf(message),
      text: JSON.stringify(message),
    })
  })
  return segments
}

function perToken(pricePerMillion: number): number {
  return pricePerMillion / 1_000_000
}

export type SegmentStatus = 'cached' | 'too-short' | 'changed' | 'moved' | 'after-change' | 'new'

export type CallReport = {
  call: number
  segments: Array<{ segment: Segment; tokens: number; status: SegmentStatus }>
  totalTokens: number
  /** Tokens billed at the cached-input price. */
  readTokens: number
  /** Tokens billed at the cache-write price. */
  writtenTokens: number
  /** Tokens billed at the ordinary input price: only when the whole prompt is under the minimum. */
  plainTokens: number
  costUsd: number
  /** The same prompt with no prompt caching at all. */
  uncachedCostUsd: number
}

function commonPrefix(a: Array<Segment>, b: Array<Segment>): number {
  let length = 0
  while (
    length < a.length &&
    length < b.length &&
    a[length]?.key === b[length]?.key &&
    a[length]?.text === b[length]?.text
  ) {
    length += 1
  }
  return length
}

/**
 * Compares a request with every earlier one, as a provider's cache would (all
 * entries are assumed to still be alive), and prices it. The match is by whole
 * segments: a segment that changes is not reused, even if it starts the same.
 */
export function reportCall(
  counter: TokenCounter,
  call: number,
  request: Array<Segment>,
  earlier: Array<Array<Segment>>,
): CallReport {
  let best: Array<Segment> = []
  let matched = 0
  for (const previous of earlier) {
    const length = commonPrefix(request, previous)
    if (length >= matched) {
      matched = length
      best = previous
    }
  }
  const tokens = request.map((segment) => counter(segment.text))
  const totalTokens = tokens.reduce((sum, value) => sum + value, 0)
  const prefixTokens = tokens.slice(0, matched).reduce((sum, value) => sum + value, 0)
  const reusable = prefixTokens >= MIN_CACHED_PREFIX
  const readTokens = reusable ? prefixTokens : 0
  const cacheable = totalTokens >= MIN_CACHED_PREFIX
  const writtenTokens = cacheable ? totalTokens - readTokens : 0
  const plainTokens = cacheable ? 0 : totalTokens

  const previousText = new Map(best.map((segment) => [segment.key, segment.text]))
  const segments = request.map((segment, index) => {
    const unchanged = previousText.get(segment.key) === segment.text
    let status: SegmentStatus = 'new'
    if (index < matched) {
      status = reusable ? 'cached' : 'too-short'
    } else if (unchanged) {
      // The first mismatch is identical text in a new position; everything after it just follows a change.
      status = index === matched ? 'moved' : 'after-change'
    } else if (previousText.has(segment.key)) {
      status = 'changed'
    }
    return { segment, tokens: tokens[index] ?? 0, status }
  })

  return {
    call,
    segments,
    totalTokens,
    readTokens,
    writtenTokens,
    plainTokens,
    costUsd:
      readTokens * perToken(PRICES.cachedInput) +
      writtenTokens * perToken(PRICES.cacheWrite) +
      plainTokens * perToken(PRICES.input),
    uncachedCostUsd: totalTokens * perToken(PRICES.input),
  }
}
