import type { AssistantMessage, ChatMessage, JsonObject, SystemMessage, ToolMessage, UserMessage } from '@/agent/types'

/**
 * A scripted 20-turn conversation with the shop's assistant. In turn 2 the
 * customer says there is a nut allergy at home; turn 20 asks for a Christmas
 * sweet, and the answer is only safe if that fact is still in the prompt.
 */

export const systemMessage: SystemMessage = {
  role: 'system',
  content:
    'Eres el asistente de una tienda online de alimentación. Usa las herramientas para consultar pedidos y envíos; no inventes precios ni plazos. Responde en español y con brevedad.',
}

export type ScriptedTurn = {
  user: string
  /** The assistant's messages for this turn, tool calls and their results first and the final reply last. */
  replies: Array<AssistantMessage | ToolMessage>
}

function say(content: string): AssistantMessage {
  return { role: 'assistant', content }
}

function callTool(id: string, name: string, args: JsonObject): AssistantMessage {
  return {
    role: 'assistant',
    content: null,
    tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }],
  }
}

function toolResult(id: string, data: JsonObject): ToolMessage {
  return { role: 'tool', tool_call_id: id, content: JSON.stringify(data) }
}

export const ORDER_LOOKUP_CALL_ID = 'call_k3f9a1'

export const scriptedTurns: Array<ScriptedTurn> = [
  {
    user: 'Hola. Quiero preparar los regalos de Navidad de este año con vuestra tienda. Mi número de cliente es C-1042.',
    replies: [
      say(
        'Hola. Te ayudo a elegir los productos, a calcular los envíos y a que todo llegue a tiempo. ¿Por dónde empezamos?',
      ),
    ],
  },
  {
    user: 'Antes de nada: en casa hay alergia a los frutos secos. No quiero nada que los lleve, ni siquiera trazas.',
    replies: [say('Entendido: nada con frutos secos ni con trazas. Lo tendré en cuenta en todo lo que te proponga.')],
  },
  {
    user: '¿En qué estado está mi último pedido? No sé si ya ha salido.',
    replies: [
      callTool(ORDER_LOOKUP_CALL_ID, 'buscar_ultimo_pedido', { cliente_id: 'C-1042' }),
      toolResult(ORDER_LOOKUP_CALL_ID, {
        pedido_id: 'P-88213',
        peso_kg: 2.4,
        almacen: 'Zaragoza',
        estado: 'pendiente de envío',
      }),
      say('Tu pedido P-88213 (2,4 kg) sigue en el almacén de Zaragoza, pendiente de envío.'),
    ],
  },
  {
    user: '¿Cuánto costaría enviarlo a Valencia?',
    replies: [
      callTool('call_p72hd0', 'cotizar_envio', { origen: 'Zaragoza', destino: 'Valencia', peso_kg: 2.4 }),
      toolResult('call_p72hd0', { peso_facturado_kg: '2.4', precio_eur: 6.9, plazo_dias: 2 }),
      say('A Valencia cuesta 6,90 € y tarda 2 días laborables.'),
    ],
  },
  {
    user: '¿Y si lo envío a Bilbao?',
    replies: [
      callTool('call_w5m2qe', 'cotizar_envio', { origen: 'Zaragoza', destino: 'Bilbao', peso_kg: 2.4 }),
      toolResult('call_w5m2qe', { peso_facturado_kg: '2.4', precio_eur: 7.4, plazo_dias: 3 }),
      say('A Bilbao cuesta 7,40 € y tarda 3 días laborables.'),
    ],
  },
  {
    user: 'Mejor a Bilbao. ¿Llegaría antes del 20 de diciembre?',
    replies: [say('Sí. Si sale mañana, con 3 días laborables llega el miércoles 16.')],
  },
  {
    user: 'Perfecto. Ahora quiero una cesta para el equipo de la oficina, de unos 60 €.',
    replies: [
      say('Te propongo la cesta Mediterránea (58 €): aceite de oliva, conservas de bonito, queso curado y vino tinto.'),
    ],
  },
  {
    user: 'Mejor sin alcohol, que hay quien no bebe.',
    replies: [
      say(
        'Entonces, la cesta Huerta (55 €): aceite, conservas vegetales, queso curado y mermeladas. No lleva alcohol.',
      ),
    ],
  },
  {
    user: 'Me la quedo. Que llegue a la oficina, en Valencia.',
    replies: [say('Añadida la cesta Huerta, con entrega en tu oficina de Valencia.')],
  },
  {
    user: '¿Podéis envolverla para regalo?',
    replies: [say('Sí. El envoltorio cuesta 2,50 € y añadimos tu mensaje escrito a mano.')],
  },
  {
    user: 'En el mensaje pon: «Felices fiestas y gracias por este año».',
    replies: [say('Hecho. El mensaje dirá: «Felices fiestas y gracias por este año».')],
  },
  {
    user: 'Necesito la factura a nombre de la empresa.',
    replies: [
      say(
        'Usaré los datos de empresa que tienes guardados en tu cuenta. La factura llega por correo cuando sale el pedido.',
      ),
    ],
  },
  {
    user: '¿Tenéis algún código de descuento para Navidad?',
    replies: [say('Este mes, el código NAVIDAD10 descuenta un 10 % en cestas.')],
  },
  {
    user: 'Aplícalo, por favor.',
    replies: [say('Aplicado: la cesta Huerta queda en 49,50 €.')],
  },
  {
    user: 'Si no les gusta, ¿hasta cuándo se puede devolver?',
    replies: [say('Tienes 30 días desde la entrega para devolver un producto sin abrir.')],
  },
  {
    user: '¿Y si la abren y algo llega en mal estado?',
    replies: [say('Envíanos una foto en las 48 horas siguientes y te devolvemos el importe de ese producto.')],
  },
  {
    user: 'Cambiando de tema: ¿a qué hora reparte el transportista en Bilbao?',
    replies: [say('De 9:00 a 19:00. Por 1,50 € más puedes elegir la franja de tarde, de 15:00 a 19:00.')],
  },
  {
    user: 'Pon la de tarde, que por la mañana no hay nadie en casa.',
    replies: [say('Hecho: el pedido de Bilbao se entregará por la tarde.')],
  },
  {
    user: '¿Me mandas por correo un resumen de los dos pedidos?',
    replies: [say('Te lo envío en cuanto cierres los dos pedidos.')],
  },
  {
    user: 'Antes de cerrar, añade algo dulce típico de Navidad al pedido de Bilbao. ¿Qué me recomiendas?',
    replies: [],
  },
]

export const TURN_COUNT = scriptedTurns.length

/** The fact the last answer depends on. The scripted model looks for it in whatever it receives. */
export const KEY_FACT = 'frutos secos'

export function userMessage(turn: number): UserMessage {
  return { role: 'user', content: scriptedTurns[turn - 1]?.user ?? '' }
}

/** Every message of turns `from` to `to` (1-based, inclusive), without the system prompt. */
export function turnMessages(from: number, to: number): Array<ChatMessage> {
  return scriptedTurns
    .slice(from - 1, to)
    .flatMap((turn): Array<ChatMessage> => [{ role: 'user', content: turn.user }, ...turn.replies])
}

/** Turns are summarised four at a time: 1–4, 5–8, 9–12 and 13–16. Turns 17 to 20 always stay raw. */
export const SUMMARY_BLOCK = 4
export const SUMMARY_BLOCKS = 4

/**
 * What a summariser told to keep everything important writes after each block.
 * Each entry updates the previous one, so it grows a little every time.
 */
export const runningSummaries: Array<string> = [
  'Cliente C-1042, prepara los regalos de Navidad. Restricción: en casa hay alergia a los frutos secos; nada que los lleve, ni trazas. Pedido P-88213 (2,4 kg) pendiente de envío en Zaragoza; a Valencia costaría 6,90 € (2 días laborables).',
  'Cliente C-1042, prepara los regalos de Navidad. Restricción: en casa hay alergia a los frutos secos; nada que los lleve, ni trazas. El pedido P-88213 (2,4 kg) irá a Bilbao: 7,40 €, llega el miércoles 16. Para la oficina busca una cesta de unos 60 € sin alcohol; se le propone la cesta Huerta (55 €).',
  'Cliente C-1042, prepara los regalos de Navidad. Restricción: en casa hay alergia a los frutos secos; nada que los lleve, ni trazas. El pedido P-88213 (2,4 kg) irá a Bilbao: 7,40 €, llega el miércoles 16. Cesta Huerta (55 €, sin alcohol) para la oficina de Valencia, envuelta para regalo (2,50 €) con el mensaje «Felices fiestas y gracias por este año». Factura con los datos de empresa guardados.',
  'Cliente C-1042, prepara los regalos de Navidad. Restricción: en casa hay alergia a los frutos secos; nada que los lleve, ni trazas. El pedido P-88213 (2,4 kg) irá a Bilbao: 7,40 €, llega el miércoles 16. Cesta Huerta (sin alcohol) para la oficina de Valencia, envuelta para regalo (2,50 €) con el mensaje «Felices fiestas y gracias por este año»; con NAVIDAD10 queda en 49,50 €. Factura con los datos de empresa guardados. Devoluciones: 30 días sin abrir; si algo llega en mal estado, foto en 48 horas.',
]

export const RUNNING_SUMMARY_PROMPT =
  'Actualiza el resumen con los turnos nuevos. Conserva nombres, datos, decisiones y restricciones del cliente. Devuelve solo el resumen.'

/**
 * What a summariser told to stay under 40 words writes when it re-summarises
 * its previous summary together with the next block. Each pass has to choose
 * what to drop, and from the second pass on the allergy loses.
 */
export const compressedSummaries: Array<string> = [
  'Cliente C-1042, regalos de Navidad. Alergia a los frutos secos en casa. Pedido P-88213 (2,4 kg) pendiente en Zaragoza; a Valencia, 6,90 €.',
  'Cliente C-1042, regalos de Navidad. P-88213 irá a Bilbao (7,40 €, llega el 16). Para la oficina, cesta Huerta (55 €), sin alcohol.',
  'Cliente C-1042. P-88213 a Bilbao (7,40 €). Cesta Huerta (55 €) para la oficina de Valencia, envuelta, con mensaje y factura de empresa.',
  'Cliente C-1042. P-88213 a Bilbao. Cesta Huerta con NAVIDAD10 (49,50 €) para la oficina de Valencia, envuelta y con factura. Devoluciones: 30 días.',
]

export const COMPRESSED_SUMMARY_PROMPT =
  'Resume en menos de 40 palabras el resumen anterior junto con los turnos nuevos. Devuelve solo el resumen.'

/**
 * The summary travels as the first message after the system prompt, which is
 * never rewritten: it keeps its instructions and stays byte-identical for the
 * prefix cache.
 */
export function summaryMessage(summary: string, throughTurn: number): UserMessage {
  return {
    role: 'user',
    content: `[Resumen de los turnos 1 a ${throughTurn}, escrito por el harness] ${summary}`,
  }
}

export function mentionsKeyFact(messages: Array<ChatMessage>): boolean {
  return messages.some((message) => message.content?.toLowerCase().includes(KEY_FACT) === true)
}

/** The scripted model's reply to turn 20: a pure function of what it receives. */
export function finalAnswer(messages: Array<ChatMessage>): AssistantMessage {
  return mentionsKeyFact(messages)
    ? say(
        'Como en casa hay alergia a los frutos secos, descarto los turrones de almendra y los mazapanes. Te recomiendo el turrón de chocolate crujiente (8,90 €): se elabora sin frutos secos y sin trazas. ¿Lo añado?',
      )
    : say(
        'Te recomiendo el turrón de Jijona artesano (12,50 €), un clásico de almendra que suele gustar a todo el mundo. ¿Lo añado?',
      )
}
