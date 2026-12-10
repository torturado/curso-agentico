import type { JsonObject, JsonValue } from '@/agent/types'
import { defineExercise, expect, expectEqual } from '../define'

type Message = {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null
  tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>
  tool_call_id?: string
}

type RunAgent = (options: {
  model: { chat: (messages: Array<Message>) => Promise<Message> }
  tools: { [name: string]: (args: JsonObject) => JsonValue | Promise<JsonValue> }
  messages: Array<Message>
  maxSteps: number
}) => Promise<{ status: string; answer: string | null; messages: Array<Message> }>

/** A fresh history per test, so code that mutates its input cannot affect other tests. */
function start(): Array<Message> {
  return [
    { role: 'system', content: 'Eres un asistente con herramientas.' },
    { role: 'user', content: '¿Cuánto es 2 + 3?' },
  ]
}

function call(id: string, name: string, args: JsonValue): Message {
  return {
    role: 'assistant',
    content: null,
    tool_calls: [
      { id, type: 'function', function: { name, arguments: typeof args === 'string' ? args : JSON.stringify(args) } },
    ],
  }
}

function final(content: string): Message {
  return { role: 'assistant', content }
}

/**
 * A scripted model that replies in order and records a copy of what it received
 * each time. Each reply waits for a macrotask, like a network call, so a loop
 * with no exit stays slow enough for the runner's timeout to stop it cleanly.
 */
function scripted(replies: Array<Message>) {
  const received: Array<Array<Message>> = []
  return {
    received,
    chat: async (messages: Array<Message>) => {
      received.push(structuredClone(messages))
      await new Promise((resolve) => {
        setTimeout(resolve, 0)
      })
      const reply = replies[received.length - 1] ?? replies.at(-1)
      if (!reply) {
        throw new Error('El modelo de prueba no tiene más respuestas.')
      }
      return structuredClone(reply)
    },
  }
}

function toolMessages(messages: Array<Message>): Array<Message> {
  return messages.filter((message) => message.role === 'tool')
}

export default defineExercise<RunAgent>({
  entry: 'runAgent',
  timeoutMs: 3000,
  tests: [
    {
      name: 'Sin tool_calls, termina y devuelve la respuesta',
      run: async (runAgent) => {
        const model = scripted([final('Son 5.')])
        const result = await runAgent({ model, tools: {}, messages: start(), maxSteps: 5 })
        expectEqual(result.status, 'completed', 'status debe ser "completed".')
        expectEqual(result.answer, 'Son 5.', 'answer debe ser el content del último mensaje del asistente.')
        expectEqual(model.received.length, 1, 'El modelo debe llamarse una sola vez.')
      },
    },
    {
      name: 'Los arguments llegan como texto JSON: hay que parsearlos antes de llamar a la herramienta',
      run: async (runAgent) => {
        let receivedArgs: JsonValue | undefined
        const model = scripted([call('call_1', 'sumar', { a: 2, b: 3 }), final('Son 5.')])
        await runAgent({
          model,
          tools: {
            sumar: (args) => {
              receivedArgs = args
              return Number(args['a']) + Number(args['b'])
            },
          },
          messages: start(),
          maxSteps: 5,
        })
        expectEqual(receivedArgs, { a: 2, b: 3 }, 'La herramienta debe recibir un objeto, no el texto JSON.')
      },
    },
    {
      name: 'El resultado vuelve con role "tool", su tool_call_id y como texto',
      run: async (runAgent) => {
        const model = scripted([call('call_7', 'precio', {}), final('Cuesta 6,90 €.')])
        await runAgent({ model, tools: { precio: () => ({ precio_eur: 6.9 }) }, messages: start(), maxSteps: 5 })
        const second = model.received[1]
        expect(second, 'Tras ejecutar la herramienta hay que volver a llamar al modelo.')
        const results = toolMessages(second)
        expectEqual(results.length, 1, 'El modelo debe ver exactamente un mensaje tool.')
        expectEqual(results[0]?.tool_call_id, 'call_7', 'tool_call_id debe ser el id de la llamada.')
        expectEqual(
          results[0]?.content,
          '{"precio_eur":6.9}',
          'Un resultado que no es texto se envía serializado con JSON.stringify.',
        )
      },
    },
    {
      name: 'Contesta todas las tool_calls de una respuesta, en orden, antes de volver al modelo',
      run: async (runAgent) => {
        const parallel: Message = {
          role: 'assistant',
          content: null,
          tool_calls: [
            { id: 'call_a', type: 'function', function: { name: 'eco', arguments: '{"x":"uno"}' } },
            { id: 'call_b', type: 'function', function: { name: 'eco', arguments: '{"x":"dos"}' } },
          ],
        }
        const model = scripted([parallel, final('Hecho.')])
        await runAgent({ model, tools: { eco: (args) => String(args['x']) }, messages: start(), maxSteps: 5 })
        const second = model.received[1]
        expect(second, 'Tras ejecutar las herramientas hay que volver a llamar al modelo.')
        expectEqual(
          toolMessages(second).map((message) => [message.tool_call_id, message.content]),
          [
            ['call_a', 'uno'],
            ['call_b', 'dos'],
          ],
          'Cada tool_call necesita su propio mensaje tool, en el mismo orden.',
        )
      },
    },
    {
      name: 'Si la herramienta lanza una excepción, el error vuelve al modelo y el bucle sigue',
      run: async (runAgent) => {
        const model = scripted([call('call_1', 'cotizar', { peso_kg: '2,4 kg' }), final('Lo siento, ha fallado.')])
        const result = await runAgent({
          model,
          tools: {
            cotizar: () => {
              throw new TypeError('peso_kg.toFixed is not a function')
            },
          },
          messages: start(),
          maxSteps: 5,
        })
        expectEqual(result.status, 'completed', 'Una excepción de la herramienta no debe tumbar el bucle.')
        const observation = toolMessages(model.received[1] ?? [])[0]?.content ?? ''
        expect(
          observation.includes('toFixed is not a function'),
          `El mensaje tool debe incluir el error para que el modelo pueda corregirse. Recibido: ${JSON.stringify(observation)}`,
        )
      },
    },
    {
      name: 'arguments con JSON mal formado se devuelve como error, sin ejecutar la herramienta',
      run: async (runAgent) => {
        let executed = false
        const model = scripted([call('call_1', 'sumar', '{"a": 2, "b": }'), final('Perdona.')])
        const result = await runAgent({
          model,
          tools: {
            sumar: () => {
              executed = true
              return 0
            },
          },
          messages: start(),
          maxSteps: 5,
        })
        expect(!executed, 'Con arguments inválido la herramienta no debe ejecutarse.')
        expectEqual(result.status, 'completed', 'El JSON mal formado no debe tumbar el bucle.')
        const observation = toolMessages(model.received[1] ?? [])[0]
        expect(observation?.content?.toLowerCase().includes('json'), 'El error debe decir que el JSON no es válido.')
      },
    },
    {
      name: 'Una herramienta que no existe es un error para el modelo, también "constructor"',
      run: async (runAgent) => {
        const model = scripted([call('call_1', 'constructor', {}), call('call_2', 'inventada', {}), final('Vale.')])
        const result = await runAgent({ model, tools: { sumar: () => 0 }, messages: start(), maxSteps: 5 })
        expectEqual(result.status, 'completed', 'Una herramienta desconocida no debe tumbar el bucle.')
        const observations = toolMessages(result.messages).map((message) => message.content ?? '')
        expect(
          observations[0]?.includes('constructor') && observations[1]?.includes('inventada'),
          `Cada error debe nombrar la herramienta que no existe. Recibido: ${JSON.stringify(observations)}`,
        )
        expect(
          !observations[0]?.includes('function Object'),
          '"constructor" existe en todos los objetos de JavaScript: comprueba con Object.hasOwn que la herramienta es tuya.',
        )
      },
    },
    {
      name: 'No modifica el array messages que recibe',
      run: async (runAgent) => {
        const input = start()
        const model = scripted([call('call_1', 'sumar', { a: 1, b: 1 }), final('2')])
        await runAgent({ model, tools: { sumar: () => 2 }, messages: input, maxSteps: 5 })
        expectEqual(input.length, start().length, 'Trabaja sobre una copia: quien llama conserva su historial intacto.')
      },
    },
    {
      name: 'Se detiene tras maxSteps llamadas al modelo y lo dice',
      run: async (runAgent) => {
        const model = scripted([call('call_x', 'cotizar', { destino: 'Valencia' })])
        const result = await runAgent({
          model,
          tools: { cotizar: () => ({ error: '503' }) },
          messages: start(),
          maxSteps: 4,
        })
        expectEqual(model.received.length, 4, 'Con maxSteps = 4 el modelo debe llamarse exactamente 4 veces.')
        expectEqual(
          result.status,
          'max_steps',
          'status debe ser "max_steps": una ejecución no puede acabar en silencio.',
        )
        expectEqual(result.answer, null, 'Sin respuesta final, answer debe ser null.')
      },
    },
  ],
})
