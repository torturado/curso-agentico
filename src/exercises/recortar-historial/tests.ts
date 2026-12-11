import { defineExercise, expect, expectEqual } from '../define'

type Message = {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null
  tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>
  tool_call_id?: string
}

type TrimHistory = (
  messages: Array<Message>,
  maxTokens: number,
  countTokens: (message: Message) => number,
) => Array<Message>

/** Deterministic stand-in for a tokenizer: about four characters per token, plus a fixed cost per message. */
function countTokens(message: Message): number {
  const text = (message.content ?? '') + (message.tool_calls ? JSON.stringify(message.tool_calls) : '')
  return 4 + Math.ceil(text.length / 4)
}

function tokensOf(messages: Array<Message>): number {
  return messages.reduce((sum, message) => sum + countTokens(message), 0)
}

function system(): Message {
  return {
    role: 'system',
    content: 'Eres el asistente de envíos de una tienda online. Usa las herramientas y no inventes precios.',
  }
}

function user(content: string): Message {
  return { role: 'user', content }
}

function assistant(content: string): Message {
  return { role: 'assistant', content }
}

function calls(...ids: Array<string>): Message {
  return {
    role: 'assistant',
    content: null,
    tool_calls: ids.map((id) => ({
      id,
      type: 'function',
      function: { name: 'cotizar_envio', arguments: '{"origen":"Zaragoza","destino":"Valencia","peso_kg":2.4}' },
    })),
  }
}

function result(id: string, content: string): Message {
  return { role: 'tool', tool_call_id: id, content }
}

/** A fresh conversation per call, so code that mutates its input cannot affect other tests. */
function conversation(): Array<Message> {
  return [
    system(),
    user('Hola, soy C-1042. En casa hay alergia a los frutos secos.'),
    assistant('Entendido, lo tendré en cuenta.'),
    user('¿Cuánto cuesta enviar mi pedido a Valencia?'),
    calls('call_1'),
    result('call_1', '{"precio_eur":6.9,"plazo_dias":2}'),
    assistant('A Valencia cuesta 6,90 € y tarda 2 días laborables.'),
    user('¿Y a Bilbao?'),
    calls('call_2'),
    result('call_2', '{"precio_eur":7.4,"plazo_dias":3}'),
    assistant('A Bilbao cuesta 7,40 € y tarda 3 días laborables.'),
    user('¿Cuál me sale más barato?'),
  ]
}

function pick(messages: Array<Message>, ...indexes: Array<number>): Array<Message> {
  return indexes.map((index) => {
    const message = messages[index]
    if (!message) {
      throw new Error(`El test usa un índice que no existe: ${index}.`)
    }
    return message
  })
}

function roles(messages: Array<Message>): string {
  return messages.map((message) => message.role).join(', ')
}

/** The two rules every OpenAI-compatible API checks about tool messages, as a Spanish explanation or null. */
function toolProblem(messages: Array<Message>): string | null {
  for (const [index, message] of messages.entries()) {
    if (message.role === 'tool') {
      const opener = messages.slice(0, index).findLast((candidate) => candidate.role !== 'tool')
      if (!opener?.tool_calls?.some((call) => call.id === message.tool_call_id)) {
        return `El mensaje tool de ${message.tool_call_id ?? '?'} llega sin el assistant que lo pidió: la API rechazaría la petición con un 400.`
      }
    }
    for (const call of message.tool_calls ?? []) {
      const answered = messages
        .slice(index + 1)
        .some((candidate) => candidate.role === 'tool' && candidate.tool_call_id === call.id)
      if (!answered) {
        return `El assistant que llama a ${call.id} llega sin su resultado: la API rechazaría la petición con un 400.`
      }
    }
  }
  return null
}

export default defineExercise<TrimHistory>({
  entry: 'trimHistory',
  timeoutMs: 2000,
  tests: [
    {
      name: 'Si todo cabe, devuelve la conversación entera y en el mismo orden',
      run: (trimHistory) => {
        const messages = conversation()
        const kept = trimHistory(messages, tokensOf(messages), countTokens)
        expectEqual(kept, conversation(), 'Con presupuesto para todo no hay que quitar nada.')
      },
    },
    {
      name: 'El prompt de sistema va siempre el primero, aunque sea el mensaje más antiguo',
      run: (trimHistory) => {
        const messages = conversation()
        const budget = tokensOf(pick(messages, 0, 10, 11))
        const kept = trimHistory(messages, budget, countTokens)
        expectEqual(
          kept[0],
          system(),
          'Si messages[0] tiene role "system", consérvalo siempre: lleva las instrucciones del agente.',
        )
      },
    },
    {
      name: 'El prompt de sistema cuenta dentro del presupuesto',
      run: (trimHistory) => {
        const messages = conversation()
        const budget = tokensOf(pick(messages, 0, 10, 11))
        const kept = trimHistory(messages, budget, countTokens)
        expect(
          tokensOf(kept) <= budget,
          `Lo que devuelves suma ${tokensOf(kept)} tokens y el máximo es ${budget}. Suma también los tokens del system.`,
        )
      },
    },
    {
      name: 'Se queda con los mensajes más recientes, en orden; un presupuesto justo cabe',
      run: (trimHistory) => {
        const messages = conversation()
        const budget = tokensOf(pick(messages, 0, 10, 11))
        const kept = trimHistory(messages, budget, countTokens)
        expectEqual(
          kept,
          pick(conversation(), 0, 10, 11),
          'Con presupuesto exacto para el system y los dos últimos mensajes, deben ir esos tres (usa <=, no <).',
        )
      },
    },
    {
      name: 'Cuando un mensaje no cabe, todo lo anterior se queda fuera',
      run: (trimHistory) => {
        const messages: Array<Message> = [
          system(),
          user('Hola.'),
          assistant(
            'Estos son todos los plazos de entrega por provincia: '.repeat(6) +
              'en la Península, de 2 a 3 días laborables desde Zaragoza.',
          ),
          user('¿Y a Bilbao?'),
          assistant('3 días laborables.'),
        ]
        const budget = tokensOf(pick(messages, 0, 1, 3, 4))
        const kept = trimHistory(messages, budget, countTokens)
        expect(
          !kept.some((message) => message.content === 'Hola.'),
          'El mensaje largo no cabe: para ahí. Si te lo saltas y sigues con «Hola.», el modelo recibe una conversación con huecos.',
        )
        expectEqual(kept, pick(messages, 0, 3, 4), 'Deben ir el system y los dos últimos mensajes.')
      },
    },
    {
      name: 'Nunca devuelve un mensaje tool sin el assistant que lo pidió',
      run: (trimHistory) => {
        const messages = conversation()
        // Room for the tool result of call_2, but not for the assistant message that made the call.
        const budget = tokensOf(pick(messages, 0, 9, 10, 11))
        const kept = trimHistory(messages, budget, countTokens)
        const problem = toolProblem(kept)
        expect(problem === null, `${problem ?? ''} Si el assistant con tool_calls no cabe, sus resultados tampoco van.`)
        expectEqual(roles(kept), 'system, assistant, user', 'Deben ir el system y los dos últimos mensajes.')
      },
    },
    {
      name: 'Con llamadas en paralelo, el assistant y todos sus resultados van juntos o no va ninguno',
      run: (trimHistory) => {
        const messages: Array<Message> = [
          system(),
          user('Compara el envío a Valencia y a Bilbao.'),
          calls('call_v', 'call_b'),
          result(
            'call_v',
            JSON.stringify({ destino: 'Valencia', precio_eur: 6.9, detalle: 'tarifa por peso '.repeat(12) }),
          ),
          result('call_b', '{"destino":"Bilbao","precio_eur":7.4}'),
          assistant('A Valencia, 6,90 €; a Bilbao, 7,40 €.'),
          user('Gracias. ¿Y a Sevilla?'),
        ]
        // Room for everything except the long first result.
        const budget = tokensOf(pick(messages, 0, 1, 2, 4, 5, 6))
        const kept = trimHistory(messages, budget, countTokens)
        const problem = toolProblem(kept)
        expect(
          problem === null,
          `${problem ?? ''} Trata el assistant con tool_calls y todos sus mensajes tool como un bloque: entra entero o no entra.`,
        )
        expectEqual(
          roles(kept),
          'system, assistant, user',
          'El bloque de las dos llamadas no cabe entero, así que se queda fuera con todo lo anterior.',
        )
      },
    },
    {
      name: 'Sin prompt de sistema, el primer mensaje se recorta como cualquier otro',
      run: (trimHistory) => {
        const messages: Array<Message> = [
          user('Mi número de cliente es C-1042.'),
          assistant('Gracias. ¿En qué te ayudo?'),
          user('¿Ha salido ya mi pedido?'),
          assistant('Todavía no: sale mañana desde Zaragoza.'),
        ]
        const budget = tokensOf(pick(messages, 2, 3))
        const kept = trimHistory(messages, budget, countTokens)
        expectEqual(
          kept.map((message) => message.content),
          ['¿Ha salido ya mi pedido?', 'Todavía no: sale mañana desde Zaragoza.'],
          'Solo se reserva el primer mensaje si su role es "system". Aquí el primero es del usuario.',
        )
      },
    },
    {
      name: 'Si no caben el prompt de sistema y el último mensaje del usuario, lanza un Error',
      run: (trimHistory) => {
        const messages: Array<Message> = [
          system(),
          user('Hola.'),
          assistant('Hola. ¿En qué te ayudo?'),
          user(`Revisa este pedido, por favor: ${'una cesta Huerta, '.repeat(20)}y nada más.`),
        ]
        const budget = tokensOf(pick(messages, 0, 3)) - 1
        let threwError = false
        let kept: Array<Message> | null = null
        try {
          kept = trimHistory(messages, budget, countTokens)
        } catch (error) {
          threwError = error instanceof Error
        }
        expect(
          threwError,
          `Debe lanzar un Error: enviar la petición sin la pregunta del usuario daría una respuesta a otra cosa. Devolviste: ${JSON.stringify(kept?.map((message) => message.role) ?? null)}.`,
        )
      },
    },
    {
      name: 'No modifica el array ni los mensajes que recibe',
      run: (trimHistory) => {
        const messages = conversation()
        trimHistory(messages, tokensOf(pick(messages, 0, 10, 11)), countTokens)
        expectEqual(messages, conversation(), 'Trabaja sobre una copia: quien llama conserva la trayectoria completa.')
      },
    },
  ],
})
