import type { Session } from '@/agent/harness'
import type { RegisteredTool } from '@/agent/tool-runtime'
import { isJsonObject } from '@/agent/types'
import type { AssistantMessage, ChatMessage, JsonObject, JsonValue, ModelResponse, ToolCall } from '@/agent/types'

export const CUSTOMER_ID = 'C-1042'

const SYSTEM_PROMPT =
  'Eres el asistente de envíos de una tienda online. Usa las herramientas para consultar datos reales; no inventes precios ni plazos. Responde en español y con brevedad.'

type Rate = { base: number; perKg: number; days: number }

const RATES = new Map<string, Rate>([
  ['Valencia', { base: 4.5, perKg: 1, days: 2 }],
  ['Bilbao', { base: 5, perKg: 1, days: 3 }],
])

export type ShippingOptions = {
  /** The rates service answers every request with an error, so the model keeps retrying. */
  ratesServiceDown: boolean
}

function buildTools({ ratesServiceDown }: ShippingOptions): Array<RegisteredTool> {
  return [
    {
      schema: {
        type: 'function',
        function: {
          name: 'buscar_ultimo_pedido',
          description:
            'Devuelve el pedido más reciente de un cliente: id, peso en kg, almacén de origen y estado. Úsala antes de cotizar un envío si no conoces el pedido.',
          parameters: {
            type: 'object',
            properties: {
              cliente_id: { type: 'string', description: 'Identificador del cliente, por ejemplo "C-1042".' },
            },
            required: ['cliente_id'],
            additionalProperties: false,
          },
        },
      },
      run: ({ cliente_id }): JsonObject => {
        if (cliente_id !== CUSTOMER_ID) {
          return { error: `No existe el cliente ${String(cliente_id)}.` }
        }
        return { pedido_id: 'P-88213', peso_kg: 2.4, almacen: 'Zaragoza', estado: 'pendiente de envío' }
      },
    },
    {
      schema: {
        type: 'function',
        function: {
          name: 'cotizar_envio',
          description:
            'Calcula el precio en euros y el plazo en días laborables de un envío entre dos ciudades españolas. peso_kg es un número en kilogramos, por ejemplo 2.4.',
          parameters: {
            type: 'object',
            properties: {
              origen: { type: 'string', description: 'Ciudad del almacén de origen.' },
              destino: { type: 'string', description: 'Ciudad de destino.' },
              peso_kg: { type: 'number', description: 'Peso del paquete en kilogramos.' },
            },
            required: ['origen', 'destino', 'peso_kg'],
            additionalProperties: false,
          },
        },
      },
      run: ({ destino, peso_kg }): JsonObject => {
        if (ratesServiceDown) {
          return { error: '503: el servicio de tarifas no responde. Reinténtalo más tarde.' }
        }
        const rate = RATES.get(String(destino))
        if (!rate) {
          return { error: `No hay tarifa para ${String(destino)}.` }
        }
        // Deliberately trusts its input, like most real tool code: a string here throws a TypeError.
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion
        const kg = peso_kg as number
        return {
          peso_facturado_kg: kg.toFixed(1),
          precio_eur: Math.round((rate.base + rate.perKg * kg) * 100) / 100,
          plazo_dias: rate.days,
        }
      },
    },
  ]
}

type ToolResult = { call: ToolCall; data: JsonObject | null }

/** Pairs every tool call the model can see with the tool message that answered it. */
function visibleToolResults(messages: Array<ChatMessage>): Array<ToolResult> {
  const calls = new Map<string, ToolCall>()
  const results: Array<ToolResult> = []
  for (const message of messages) {
    if (message.role === 'assistant') {
      for (const call of message.tool_calls ?? []) {
        calls.set(call.id, call)
      }
    }
    if (message.role === 'tool') {
      const call = calls.get(message.tool_call_id)
      if (!call) {
        continue
      }
      let data: JsonObject | null = null
      try {
        const parsed: unknown = JSON.parse(message.content)
        data = isJsonObject(parsed) ? parsed : null
      } catch {
        // Error observations are plain text, not JSON.
      }
      results.push({ call, data })
    }
  }
  return results
}

function callTool(messages: Array<ChatMessage>, name: string, args: JsonObject, thought: string): ModelResponse {
  // Deterministic ids keep the trace stable across reruns.
  const id = `call_${(messages.length * 7919 + name.length * 104_729).toString(36)}`
  const message: AssistantMessage = {
    role: 'assistant',
    content: thought,
    tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }],
  }
  return { message, finish_reason: 'tool_calls' }
}

function answer(content: string): ModelResponse {
  return { message: { role: 'assistant', content }, finish_reason: 'stop' }
}

function euros(value: JsonValue | undefined): string {
  return typeof value === 'number' ? value.toLocaleString('es-ES', { minimumFractionDigits: 2 }) : String(value)
}

/**
 * A scripted stand-in for the model. It is a pure function of the messages it
 * receives, so it reacts to whatever the harness does or forgets to do.
 */
function shippingModel(messages: Array<ChatMessage>): ModelResponse {
  const userIndex = messages.findLastIndex((message) => message.role === 'user')
  const question = messages[userIndex]
  const isFollowUp = question?.role === 'user' && question.content.includes('Bilbao')
  const destination = isFollowUp ? 'Bilbao' : 'Valencia'
  const results = visibleToolResults(messages)

  const order = results.find(
    (result) => result.call.function.name === 'buscar_ultimo_pedido' && result.data?.['pedido_id'],
  )
  if (!order) {
    if (isFollowUp) {
      return answer(
        '¿Qué paquete quieres enviar a Bilbao? En esta conversación no tengo ningún pedido. Dime tu número de cliente y lo busco.',
      )
    }
    return callTool(messages, 'buscar_ultimo_pedido', { cliente_id: CUSTOMER_ID }, 'Primero busco tu último pedido.')
  }

  const currentTurn = visibleToolResults(messages.slice(userIndex))
  const quotes = currentTurn.filter((result) => result.call.function.name === 'cotizar_envio')
  const quote = quotes.find((result) => typeof result.data?.['precio_eur'] === 'number')
  if (quote) {
    const price = euros(quote.data?.['precio_eur'])
    const days = String(quote.data?.['plazo_dias'])
    return answer(
      isFollowUp
        ? `A Bilbao costaría ${price} € y tardaría ${days} días laborables.`
        : `Tu último pedido (P-88213, 2,4 kg) sale del almacén de Zaragoza. Enviarlo a Valencia cuesta ${price} € y tarda ${days} días laborables.`,
    )
  }

  const origin = String(order.data?.['almacen'])
  if (quotes.length === 0 && !isFollowUp) {
    // First attempt copies the weight the way a Spanish-speaking user would write it.
    return callTool(
      messages,
      'cotizar_envio',
      { origen: origin, destino: destination, peso_kg: '2,4 kg' },
      'Ahora calculo el envío desde el almacén.',
    )
  }
  const thought =
    quotes.length === 0
      ? 'Calculo el envío a Bilbao con el mismo pedido.'
      : 'La herramienta ha devuelto un error; lo intento de nuevo.'
  return callTool(messages, 'cotizar_envio', { origen: origin, destino: destination, peso_kg: 2.4 }, thought)
}

export function buildShippingSession(options: ShippingOptions): Session {
  return {
    system: SYSTEM_PROMPT,
    userTurns: [
      `¿Cuánto me costaría enviar mi último pedido a Valencia? Mi número de cliente es ${CUSTOMER_ID}.`,
      '¿Y si lo envío a Bilbao?',
    ],
    tools: buildTools(options),
    model: shippingModel,
  }
}
