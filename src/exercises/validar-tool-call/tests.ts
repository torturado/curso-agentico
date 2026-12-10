import type { JsonObject, JsonValue } from '@/agent/types'
import { defineExercise, expect, expectEqual } from '../define'

type PropertyType = 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object'

type Parameters = {
  type: 'object'
  properties: { [field: string]: { type: PropertyType } }
  required?: Array<string>
  additionalProperties?: boolean
}

type RegisteredTool = {
  parameters: Parameters
  run: (args: JsonObject) => JsonValue | Promise<JsonValue>
}

type Registry = { [name: string]: RegisteredTool }

type Call = { id: string; type: 'function'; function: { name: string; arguments: string } }

type ToolMessage = { role: 'tool'; tool_call_id: string; content: string }

type ExecuteToolCall = (call: Call, registry: Registry) => Promise<ToolMessage>

function call(id: string, name: string, args: JsonValue | string): Call {
  return {
    id,
    type: 'function',
    function: { name, arguments: typeof args === 'string' ? args : JSON.stringify(args) },
  }
}

const shippingParameters: Parameters = {
  type: 'object',
  properties: { origen: { type: 'string' }, destino: { type: 'string' }, peso_kg: { type: 'number' } },
  required: ['origen', 'destino', 'peso_kg'],
  additionalProperties: false,
}

/** Records every call a tool receives, so tests can check that invalid calls never ran. */
function spy(result: (args: JsonObject) => JsonValue | Promise<JsonValue>) {
  const received: Array<JsonObject> = []
  return {
    received,
    run: (args: JsonObject) => {
      received.push(structuredClone(args))
      return result(args)
    },
  }
}

/** A fresh registry per test, so code that mutates it cannot affect other tests. */
function shippingRegistry(run: RegisteredTool['run']) {
  return { cotizar_envio: { parameters: structuredClone(shippingParameters), run } } satisfies Registry
}

function isToolMessage(value: unknown): value is ToolMessage {
  return typeof value === 'object' && value !== null && 'role' in value && 'tool_call_id' in value
}

/** Runs the learner's function and checks the parts of the contract every test shares. */
async function execute(executeToolCall: ExecuteToolCall, toolCall: Call, registry: Registry): Promise<ToolMessage> {
  let message: unknown
  try {
    message = await executeToolCall(toolCall, registry)
  } catch (error) {
    expect(
      false,
      `executeToolCall no debe lanzar nunca: devuelve el error como mensaje tool. Ha lanzado: ${String(error)}`,
    )
  }
  expect(isToolMessage(message), 'executeToolCall debe devolver un objeto { role, tool_call_id, content }.')
  expectEqual(message.role, 'tool', 'role debe ser "tool".')
  expectEqual(message.tool_call_id, toolCall.id, 'tool_call_id debe ser el id de la llamada.')
  expect(
    typeof message.content === 'string',
    `content debe ser siempre texto. Recibido: ${JSON.stringify(message.content) ?? 'undefined'}`,
  )
  return message
}

const validArguments = { origen: 'Zaragoza', destino: 'Valencia', peso_kg: 2.4 }

export default defineExercise<ExecuteToolCall>({
  entry: 'executeToolCall',
  timeoutMs: 3000,
  tests: [
    {
      name: 'Una llamada válida ejecuta la herramienta con los argumentos ya parseados',
      run: async (executeToolCall) => {
        const tool = spy(() => ({ precio_eur: 6.9, plazo_dias: 2 }))
        const message = await execute(
          executeToolCall,
          call('call_1', 'cotizar_envio', validArguments),
          shippingRegistry(tool.run),
        )
        expectEqual(tool.received, [validArguments], 'La herramienta debe recibir un objeto, no el texto JSON.')
        expectEqual(
          message,
          { role: 'tool', tool_call_id: 'call_1', content: '{"precio_eur":6.9,"plazo_dias":2}' },
          'Un resultado que no es texto se envía serializado con JSON.stringify.',
        )
      },
    },
    {
      name: 'Espera a las herramientas async antes de serializar el resultado',
      run: async (executeToolCall) => {
        const registry = shippingRegistry(async () => {
          await new Promise((resolve) => {
            setTimeout(resolve, 0)
          })
          return { precio_eur: 7.4, plazo_dias: 3 }
        })
        const message = await execute(executeToolCall, call('call_2', 'cotizar_envio', validArguments), registry)
        expectEqual(
          message.content,
          '{"precio_eur":7.4,"plazo_dias":3}',
          'run puede devolver una promesa: usa await. JSON.stringify de una promesa da "{}".',
        )
      },
    },
    {
      name: 'Un resultado que ya es texto va tal cual, sin comillas de más',
      run: async (executeToolCall) => {
        const registry = shippingRegistry(() => 'Pedido P-88213 en reparto.')
        const message = await execute(executeToolCall, call('call_3', 'cotizar_envio', validArguments), registry)
        expectEqual(
          message.content,
          'Pedido P-88213 en reparto.',
          'JSON.stringify de un texto le añade comillas: serializa solo lo que no es texto.',
        )
      },
    },
    {
      name: 'Una herramienta que no existe es un error para el modelo',
      run: async (executeToolCall) => {
        const tool = spy(() => 'ok')
        const message = await execute(
          executeToolCall,
          call('call_4', 'cotizar_envío', validArguments),
          shippingRegistry(tool.run),
        )
        expect(
          message.content.includes('cotizar_envío'),
          `El error debe nombrar la herramienta que no existe. Recibido: ${JSON.stringify(message.content)}`,
        )
        expectEqual(tool.received.length, 0, 'No debe ejecutarse ninguna herramienta.')
      },
    },
    {
      name: '"constructor" y "toString" tampoco son herramientas, aunque todo objeto los tenga',
      run: async (executeToolCall) => {
        for (const name of ['constructor', 'toString']) {
          const message = await execute(
            executeToolCall,
            call('call_5', name, {}),
            shippingRegistry(() => 'ok'),
          )
          expect(
            message.content.includes(name) && !message.content.includes('[object'),
            `"${name}" se hereda de Object.prototype: comprueba con Object.hasOwn(registry, name) que la herramienta es tuya. Recibido: ${JSON.stringify(message.content)}`,
          )
        }
      },
    },
    {
      name: 'arguments que no es JSON, o que no es un objeto, se devuelve como error sin ejecutar nada',
      run: async (executeToolCall) => {
        const tool = spy(() => 'ok')
        const malformed = await execute(
          executeToolCall,
          call('call_6', 'cotizar_envio', '{"origen":"Zaragoza","destino":"Valencia","peso_kg":2,4}'),
          shippingRegistry(tool.run),
        )
        expect(
          /json/i.test(malformed.content),
          `Con JSON mal formado, el error debe decir que el JSON no es válido. Recibido: ${JSON.stringify(malformed.content)}`,
        )
        for (const text of ['null', '[2.4]', '"Zaragoza"']) {
          const message = await execute(
            executeToolCall,
            call('call_7', 'cotizar_envio', text),
            shippingRegistry(tool.run),
          )
          expect(
            /objeto|object/i.test(message.content),
            `arguments = ${text} es JSON válido pero no un objeto: el error debe decirlo. Recibido: ${JSON.stringify(message.content)}`,
          )
        }
        expectEqual(tool.received.length, 0, 'Con arguments inválido la herramienta no debe ejecutarse.')
      },
    },
    {
      name: 'Si falta un campo obligatorio, el error lo nombra y no se ejecuta nada',
      run: async (executeToolCall) => {
        const tool = spy(() => 'ok')
        const message = await execute(
          executeToolCall,
          call('call_8', 'cotizar_envio', { origen: 'Zaragoza', destino: 'Valencia' }),
          shippingRegistry(tool.run),
        )
        expect(
          message.content.includes('peso_kg'),
          `El error debe nombrar el campo que falta. Recibido: ${JSON.stringify(message.content)}`,
        )
        expectEqual(tool.received.length, 0, 'Con un campo obligatorio ausente, la herramienta no debe ejecutarse.')
      },
    },
    {
      name: 'Cada campo debe tener el tipo que dice su esquema',
      run: async (executeToolCall) => {
        const tool = spy(() => 'ok')
        const registry = {
          ...shippingRegistry(tool.run),
          buscar_pedidos: {
            parameters: {
              type: 'object',
              properties: {
                cliente_id: { type: 'string' },
                limite: { type: 'integer' },
                incluir_enviados: { type: 'boolean' },
              },
              required: ['cliente_id'],
            },
            run: tool.run,
          },
        } satisfies Registry
        const cases: Array<{ name: string; args: JsonObject; field: string; type: string }> = [
          { name: 'cotizar_envio', args: { ...validArguments, peso_kg: '2,4 kg' }, field: 'peso_kg', type: 'number' },
          { name: 'buscar_pedidos', args: { cliente_id: 'C-1042', limite: 2.5 }, field: 'limite', type: 'integer' },
          {
            name: 'buscar_pedidos',
            args: { cliente_id: 'C-1042', incluir_enviados: 'sí' },
            field: 'incluir_enviados',
            type: 'boolean',
          },
          { name: 'buscar_pedidos', args: { cliente_id: null }, field: 'cliente_id', type: 'string' },
        ]
        for (const each of cases) {
          const message = await execute(executeToolCall, call('call_9', each.name, each.args), registry)
          expect(
            message.content.includes(each.field) && message.content.includes(each.type),
            `Con ${JSON.stringify(each.args)}, el error debe nombrar el campo ${each.field} y el tipo esperado, ${each.type}. Recibido: ${JSON.stringify(message.content)}`,
          )
        }
        expectEqual(tool.received.length, 0, 'Con un tipo incorrecto, la herramienta no debe ejecutarse.')
      },
    },
    {
      name: 'Con additionalProperties: false, un campo de más es un error; sin esa regla, se acepta',
      run: async (executeToolCall) => {
        const strict = spy(() => 'ok')
        const message = await execute(
          executeToolCall,
          call('call_10', 'cotizar_envio', { ...validArguments, urgente: true }),
          shippingRegistry(strict.run),
        )
        expect(
          message.content.includes('urgente'),
          `El error debe nombrar el campo que sobra. Recibido: ${JSON.stringify(message.content)}`,
        )
        expectEqual(strict.received.length, 0, 'Con un campo no permitido, la herramienta no debe ejecutarse.')

        const lenient = spy(() => 'ok')
        const open: Parameters = {
          type: 'object',
          properties: structuredClone(shippingParameters.properties),
          required: ['origen', 'destino', 'peso_kg'],
        }
        await execute(executeToolCall, call('call_11', 'cotizar_envio', { ...validArguments, urgente: true }), {
          cotizar_envio: { parameters: open, run: lenient.run },
        })
        expectEqual(
          lenient.received.length,
          1,
          'Si el esquema no dice additionalProperties: false, los campos de más están permitidos.',
        )
      },
    },
    {
      name: 'Si la herramienta lanza un error, también async, vuelve como texto y no se propaga',
      run: async (executeToolCall) => {
        const sync = await execute(
          executeToolCall,
          call('call_12', 'cotizar_envio', validArguments),
          shippingRegistry(() => {
            throw new TypeError('peso_kg.toFixed is not a function')
          }),
        )
        expect(
          sync.content.includes('toFixed is not a function'),
          `El mensaje tool debe incluir el error para que el modelo pueda reaccionar. Recibido: ${JSON.stringify(sync.content)}`,
        )
        const failing = await execute(
          executeToolCall,
          call('call_13', 'cotizar_envio', validArguments),
          shippingRegistry(() => {
            const rejection = Promise.reject(new Error('503: el servicio de tarifas no responde'))
            // Marks the rejection as handled, so a solution that never awaits it fails this test instead of crashing the runner.
            rejection.catch(() => undefined)
            return rejection
          }),
        )
        expect(
          failing.content.includes('503'),
          `Una herramienta async que falla rechaza su promesa: solo la capturas si haces await dentro del try. Recibido: ${JSON.stringify(failing.content)}`,
        )
      },
    },
  ],
})
