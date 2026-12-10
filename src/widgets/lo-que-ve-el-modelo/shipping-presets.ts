import type { JsonObject, ToolCall, ToolSchema } from '@/agent/types'
import { CUSTOMER_ID, buildShippingSession } from '@/widgets/harness/shipping-session'
import type { ConversationMessage } from './render-prompt'

const session = buildShippingSession({ ratesServiceDown: false })

export const shippingTools: Array<ToolSchema> = session.tools.map((tool) => tool.schema)

function runTool(name: string, args: JsonObject): string {
  const tool = session.tools.find((candidate) => candidate.schema.function.name === name)
  return JSON.stringify(tool ? tool.run(args) : { error: `No existe la herramienta ${name}.` })
}

function call(id: string, name: string, args: JsonObject): ToolCall {
  return { id, type: 'function', function: { name, arguments: JSON.stringify(args) } }
}

const orderArgs: JsonObject = { cliente_id: CUSTOMER_ID }
const quoteArgs: JsonObject = { origen: 'Zaragoza', destino: 'Valencia', peso_kg: 2.4 }

export type PresetId = 'conversacion' | 'herramientas' | 'llamada'

export type Preset = {
  id: PresetId
  label: string
  /** What the learner should look for in the rendered text. */
  hint: string
  messages: Array<ConversationMessage>
  /** Whether the request sends tool definitions when the preset is chosen. */
  withTools: boolean
}

export const presets: Array<Preset> = [
  {
    id: 'conversacion',
    label: 'Conversación',
    hint: 'Dos preguntas del cliente y una respuesta anterior. Fíjate en el bloque <think> vacío que la plantilla añade a la respuesta antigua.',
    messages: [
      { role: 'system', content: session.system },
      { role: 'user', content: '¿Cuánto tarda un envío a Valencia?' },
      { role: 'assistant', content: 'Desde nuestro almacén de Zaragoza, dos días laborables.' },
      { role: 'user', content: '¿Y a Bilbao?' },
    ],
    withTools: false,
  },
  {
    id: 'herramientas',
    label: 'Con herramientas',
    hint: 'La primera petición del asistente de envíos. Busca dónde acaban las dos herramientas y cuántos tokens ocupan.',
    messages: [
      { role: 'system', content: session.system },
      { role: 'user', content: session.userTurns[0] ?? '' },
    ],
    withTools: true,
  },
  {
    id: 'llamada',
    label: 'Llamada y resultado',
    hint: 'Dos pasos del bucle: cada llamada sale como <function=…> y cada resultado vuelve dentro de un turno user.',
    messages: [
      { role: 'system', content: session.system },
      { role: 'user', content: session.userTurns[0] ?? '' },
      {
        role: 'assistant',
        content: null,
        reasoning_content: 'Para cotizar necesito el peso y el almacén del pedido. Primero lo busco.',
        tool_calls: [call('call_1', 'buscar_ultimo_pedido', orderArgs)],
      },
      { role: 'tool', tool_call_id: 'call_1', content: runTool('buscar_ultimo_pedido', orderArgs) },
      {
        role: 'assistant',
        content: null,
        reasoning_content: 'El pedido pesa 2,4 kg y sale de Zaragoza. Cotizo el envío a Valencia.',
        tool_calls: [call('call_2', 'cotizar_envio', quoteArgs)],
      },
      { role: 'tool', tool_call_id: 'call_2', content: runTool('cotizar_envio', quoteArgs) },
    ],
    withTools: true,
  },
]
