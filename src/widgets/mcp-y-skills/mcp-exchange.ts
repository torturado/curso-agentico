import type { AssistantMessage, ChatMessage, JsonObject, JsonValue } from '@/agent/types'
import type { Highlight } from '@/widgets/llamadas-a-herramientas/format-json'
import { QUOTE_ARGUMENTS, quoteObservation, quoteTool } from '@/widgets/llamadas-a-herramientas/shipping-call'

/**
 * Scripted exchanges between a host, its MCP client and an «envios» MCP server
 * that exposes the course's cotizar_envio tool. Every JSON-RPC message follows
 * the shapes of MCP revision 2026-07-28; the model's turns use the course's
 * Chat Completions format.
 */

export type Party = 'usuario' | 'modelo' | 'host' | 'cliente' | 'servidor'

/** `noun` reads after «del» and «al» in a sentence. */
export const parties: Array<{ id: Party; label: string; noun: string }> = [
  { id: 'usuario', label: 'Usuario', noun: 'usuario' },
  { id: 'modelo', label: 'Modelo', noun: 'modelo' },
  { id: 'host', label: 'Harness', noun: 'harness' },
  { id: 'cliente', label: 'Cliente MCP', noun: 'cliente MCP' },
  { id: 'servidor', label: 'Servidor de envíos', noun: 'servidor de envíos' },
]

export type ExchangeStep = {
  from: Party
  to: Party
  title: string
  note: string
  body: { kind: 'json'; value: JsonValue; highlight?: Highlight } | { kind: 'message'; message: ChatMessage }
}

export type ScenarioId = 'correcta' | 'error-herramienta' | 'herramienta-desconocida' | 'version'

export type Scenario = {
  id: ScenarioId
  label: string
  summary: string
  steps: Array<ExchangeStep>
}

const PROTOCOL_VERSION = '2026-07-28'

function requestMeta(version: string): JsonObject {
  return {
    'io.modelcontextprotocol/protocolVersion': version,
    'io.modelcontextprotocol/clientInfo': { name: 'asistente-tienda', version: '2.3.0' },
    'io.modelcontextprotocol/clientCapabilities': {},
  }
}

const resultMeta: JsonObject = { 'io.modelcontextprotocol/serverInfo': { name: 'envios', version: '1.4.0' } }

const definition = quoteTool.schema.function

const mcpTool: JsonObject = {
  name: definition.name,
  title: 'Cotizar un envío',
  description: definition.description,
  inputSchema: definition.parameters,
}

function request(id: number, method: string, params: JsonObject, version = PROTOCOL_VERSION): JsonObject {
  return { jsonrpc: '2.0', id, method, params: { ...params, _meta: requestMeta(version) } }
}

function result(id: number, value: JsonObject): JsonObject {
  return { jsonrpc: '2.0', id, result: { resultType: 'complete', ...value, _meta: resultMeta } }
}

function toolCall(id: string, name: string, args: JsonObject, content: string | null = null): ChatMessage {
  const message: AssistantMessage = {
    role: 'assistant',
    content,
    tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }],
  }
  return message
}

function textResult(id: number, text: string, isError: boolean): JsonObject {
  return result(id, { content: [{ type: 'text', text }], isError })
}

const QUESTION = '¿Cuánto cuesta enviar 2,4 kg de Zaragoza a Valencia?'

const correctScenario: Scenario = {
  id: 'correcta',
  label: 'Llamada correcta',
  summary: 'El recorrido completo, de la pregunta a la respuesta, con un servidor que acaba de conectarse.',
  steps: [
    {
      from: 'cliente',
      to: 'servidor',
      title: 'El cliente pregunta al servidor qué versiones admite y qué ofrece',
      note: 'server/discover es opcional. El cliente podría llamar directamente a tools/list y tratar el error si la versión no encaja. Como toda petición, lleva en _meta la versión del protocolo, el nombre y la versión del cliente y sus capacidades, que son las funciones opcionales del protocolo que admite (aquí, ninguna).',
      body: { kind: 'json', value: request(1, 'server/discover', {}) },
    },
    {
      from: 'servidor',
      to: 'cliente',
      title: 'El servidor responde con su identidad y lo que ofrece',
      note: 'supportedVersions dice qué revisiones del protocolo admite, y capabilities, qué primitivas expone (aquí, solo tools). instructions es una orientación en lenguaje natural que el host puede pasar al modelo.',
      body: {
        kind: 'json',
        value: result(1, {
          supportedVersions: [PROTOCOL_VERSION],
          capabilities: { tools: {} },
          instructions: 'Cotiza envíos de paquetes entre ciudades españolas. Los pesos van en kilogramos.',
          ttlMs: 3_600_000,
          cacheScope: 'public',
        }),
        highlight: { kind: 'contains', text: '"capabilities"' },
      },
    },
    {
      from: 'cliente',
      to: 'servidor',
      title: 'El cliente pide la lista de herramientas',
      note: 'Lleva el mismo _meta que la petición anterior. Sin sesión de protocolo, cada petición tiene que entenderse por sí sola.',
      body: { kind: 'json', value: request(2, 'tools/list', {}) },
    },
    {
      from: 'servidor',
      to: 'cliente',
      title: 'El servidor describe sus herramientas',
      note: 'La definición es la misma que en el módulo 3, con inputSchema en vez de parameters. ttlMs permite al cliente reutilizar la lista durante 5 minutos, y cacheScope con el valor public dice que no contiene datos de ningún usuario.',
      body: {
        kind: 'json',
        value: result(2, { tools: [mcpTool], ttlMs: 300_000, cacheScope: 'public' }),
        highlight: { kind: 'contains', text: '"ttlMs"' },
      },
    },
    {
      from: 'usuario',
      to: 'host',
      title: 'El usuario pregunta',
      note: 'Descubrir herramientas es trabajo del cliente, y hasta aquí el modelo no ha intervenido.',
      body: { kind: 'message', message: { role: 'user', content: QUESTION } },
    },
    {
      from: 'host',
      to: 'modelo',
      title: 'El host convierte la lista en el parámetro tools del modelo',
      note: 'inputSchema pasa a ser parameters, y la pregunta va en messages. El modelo recibe una herramienta como cualquier otra y no sabe que viene de un servidor MCP.',
      body: {
        kind: 'json',
        value: {
          tools: [
            {
              type: 'function',
              function: {
                name: definition.name,
                description: definition.description,
                parameters: definition.parameters,
              },
            },
          ],
        },
        highlight: { kind: 'contains', text: '"parameters"' },
      },
    },
    {
      from: 'modelo',
      to: 'host',
      title: 'El modelo pide una llamada',
      note: 'Como en el módulo 3, el modelo escribe la llamada en su formato y el motor de inferencia la convierte en tool_calls. MCP no cambia nada de esto.',
      body: { kind: 'message', message: toolCall('call_v7Rk2Lp9', definition.name, QUOTE_ARGUMENTS) },
    },
    {
      from: 'cliente',
      to: 'servidor',
      title: 'El cliente traduce la llamada a tools/call',
      note: 'El host ha parseado y validado el texto JSON del modelo antes de enviarlo, y arguments ya es un objeto.',
      body: {
        kind: 'json',
        value: request(3, 'tools/call', { name: definition.name, arguments: QUOTE_ARGUMENTS }),
        highlight: { kind: 'contains', text: '"method"' },
      },
    },
    {
      from: 'servidor',
      to: 'cliente',
      title: 'El servidor ejecuta la herramienta y devuelve el resultado',
      note: 'content es una lista de bloques, aquí uno solo de texto. isError: false indica que la herramienta ha funcionado.',
      body: {
        kind: 'json',
        value: textResult(3, quoteObservation.ok, false),
        highlight: { kind: 'contains', text: '"isError"' },
      },
    },
    {
      from: 'host',
      to: 'modelo',
      title: 'El host devuelve el resultado al modelo',
      note: 'El texto de content se convierte en un mensaje tool con el id de la llamada, como cualquier otro resultado.',
      body: { kind: 'message', message: { role: 'tool', tool_call_id: 'call_v7Rk2Lp9', content: quoteObservation.ok } },
    },
    {
      from: 'modelo',
      to: 'usuario',
      title: 'El modelo responde',
      note: 'El host ha hecho de intermediario en cada paso, y el modelo no ha hablado nunca con el servidor.',
      body: {
        kind: 'message',
        message: {
          role: 'assistant',
          content: 'Enviar 2,4 kg de Zaragoza a Valencia cuesta 6,90 € y tarda 2 días laborables.',
        },
      },
    },
  ],
}

const OVERWEIGHT = { origen: 'Zaragoza', destino: 'Valencia', peso_kg: 2400 }
const OVERWEIGHT_TEXT =
  'peso_kg = 2400 supera el máximo de 30 kg por paquete. peso_kg va en kilogramos: si tienes el peso en gramos, divídelo entre 1000.'

const toolErrorScenario: Scenario = {
  id: 'error-herramienta',
  label: 'Error de la herramienta',
  summary:
    'La herramienta no puede hacer lo que se le pide. El servidor lo dice dentro de result, con isError: true, y el modelo se corrige.',
  steps: [
    {
      from: 'usuario',
      to: 'host',
      title: 'El usuario pregunta, con el peso en gramos',
      note: 'El cliente tiene la lista de herramientas en caché (ttlMs) y no vuelve a pedirla.',
      body: {
        kind: 'message',
        message: {
          role: 'user',
          content: 'Tengo un paquete de 2400 g en Zaragoza. ¿Cuánto cuesta enviarlo a Valencia?',
        },
      },
    },
    {
      from: 'modelo',
      to: 'host',
      title: 'El modelo copia los gramos en un campo en kilogramos',
      note: 'El esquema pide un número y 2400 lo es. La validación del host lo deja pasar.',
      body: { kind: 'message', message: toolCall('call_b3Nq8Wd1', definition.name, OVERWEIGHT) },
    },
    {
      from: 'cliente',
      to: 'servidor',
      title: 'El cliente envía tools/call',
      note: 'La petición MCP es correcta.',
      body: { kind: 'json', value: request(4, 'tools/call', { name: definition.name, arguments: OVERWEIGHT }) },
    },
    {
      from: 'servidor',
      to: 'cliente',
      title: 'Error de ejecución: isError: true',
      note: 'El protocolo ha funcionado, y lo que falla es el dato, que con 2400 kg supera el máximo por paquete. El error va dentro de result, y no como error JSON-RPC, para que el modelo lo reciba y pueda corregirse.',
      body: {
        kind: 'json',
        value: textResult(4, OVERWEIGHT_TEXT, true),
        highlight: { kind: 'contains', text: '"isError"' },
      },
    },
    {
      from: 'host',
      to: 'modelo',
      title: 'El host pasa el error al modelo como resultado',
      note: 'Chat Completions no tiene campo de error, y el fallo se explica en el texto. Con la Messages API de Anthropic, el host añadiría is_error: true al tool_result.',
      body: { kind: 'message', message: { role: 'tool', tool_call_id: 'call_b3Nq8Wd1', content: OVERWEIGHT_TEXT } },
    },
    {
      from: 'modelo',
      to: 'host',
      title: 'El modelo corrige la llamada',
      note: 'El mensaje de error decía qué estaba mal y cómo arreglarlo.',
      body: { kind: 'message', message: toolCall('call_h6Tc4Ys0', definition.name, QUOTE_ARGUMENTS) },
    },
    {
      from: 'cliente',
      to: 'servidor',
      title: 'Segundo tools/call',
      note: 'Cada petición JSON-RPC lleva su propio id.',
      body: { kind: 'json', value: request(5, 'tools/call', { name: definition.name, arguments: QUOTE_ARGUMENTS }) },
    },
    {
      from: 'servidor',
      to: 'cliente',
      title: 'Ahora sí, el resultado',
      note: 'isError: false.',
      body: {
        kind: 'json',
        value: textResult(5, quoteObservation.ok, false),
        highlight: { kind: 'contains', text: '"isError"' },
      },
    },
    {
      from: 'host',
      to: 'modelo',
      title: 'El host devuelve el resultado al modelo',
      note: 'Un mensaje tool por llamada, cada uno con su id.',
      body: { kind: 'message', message: { role: 'tool', tool_call_id: 'call_h6Tc4Ys0', content: quoteObservation.ok } },
    },
    {
      from: 'modelo',
      to: 'usuario',
      title: 'El modelo responde',
      note: 'El agente ha resuelto el error solo, sin que el usuario lo vea.',
      body: {
        kind: 'message',
        message: {
          role: 'assistant',
          content: '2400 g son 2,4 kg. Enviarlo de Zaragoza a Valencia cuesta 6,90 € y tarda 2 días laborables.',
        },
      },
    },
  ],
}

const UNKNOWN_TOOL = 'cotizar_envio_urgente'

const unknownToolScenario: Scenario = {
  id: 'herramienta-desconocida',
  label: 'Herramienta desconocida',
  summary:
    'El modelo inventa un nombre. El servidor responde con un error de protocolo, que el modelo no ve a menos que el host lo convierta en un resultado.',
  steps: [
    {
      from: 'usuario',
      to: 'host',
      title: 'El usuario pide un envío urgente',
      note: 'El servidor de envíos solo tiene cotizar_envio, y el host lo sabe por la lista que tiene en caché.',
      body: {
        kind: 'message',
        message: { role: 'user', content: '¿Cuánto cuesta enviar urgente 2,4 kg de Zaragoza a Valencia?' },
      },
    },
    {
      from: 'modelo',
      to: 'host',
      title: 'El modelo llama a una herramienta que no existe',
      note: 'Ha deducido el nombre de la pregunta. Un host que comparara el nombre con la lista lo pararía aquí, como en el módulo 3. Este lo reenvía.',
      body: { kind: 'message', message: toolCall('call_m2Fx7Qa5', UNKNOWN_TOOL, QUOTE_ARGUMENTS) },
    },
    {
      from: 'cliente',
      to: 'servidor',
      title: 'El cliente envía tools/call',
      note: 'Con un nombre que el servidor no conoce.',
      body: { kind: 'json', value: request(6, 'tools/call', { name: UNKNOWN_TOOL, arguments: QUOTE_ARGUMENTS }) },
    },
    {
      from: 'servidor',
      to: 'cliente',
      title: 'Error de protocolo: -32602',
      note: 'La petición no tiene sentido para el servidor, que responde con error en lugar de result. Como es un error JSON-RPC, lo recibe el cliente, y el modelo no lo ve.',
      body: {
        kind: 'json',
        value: { jsonrpc: '2.0', id: 6, error: { code: -32_602, message: `Unknown tool: ${UNKNOWN_TOOL}` } },
        highlight: { kind: 'contains', text: '"code"' },
      },
    },
    {
      from: 'host',
      to: 'modelo',
      title: 'El host convierte el error en un resultado',
      note: 'La llamada del modelo necesita su mensaje tool. Si el host se limitara a registrar el error, el modelo no sabría qué ha pasado.',
      body: {
        kind: 'message',
        message: {
          role: 'tool',
          tool_call_id: 'call_m2Fx7Qa5',
          content: `Error: la herramienta "${UNKNOWN_TOOL}" no existe en el servidor "envios". Herramientas disponibles: ${definition.name}.`,
        },
      },
    },
    {
      from: 'modelo',
      to: 'host',
      title: 'El modelo usa la herramienta que existe',
      note: 'Con la lista de herramientas disponibles, elige la correcta.',
      body: { kind: 'message', message: toolCall('call_p9Gd3Hn6', definition.name, QUOTE_ARGUMENTS) },
    },
    {
      from: 'cliente',
      to: 'servidor',
      title: 'tools/call con el nombre correcto',
      note: 'Una petición nueva, con su propio id.',
      body: { kind: 'json', value: request(7, 'tools/call', { name: definition.name, arguments: QUOTE_ARGUMENTS }) },
    },
    {
      from: 'servidor',
      to: 'cliente',
      title: 'El resultado',
      note: 'isError: false.',
      body: { kind: 'json', value: textResult(7, quoteObservation.ok, false) },
    },
    {
      from: 'host',
      to: 'modelo',
      title: 'El host devuelve el resultado al modelo',
      note: 'Como en la llamada correcta.',
      body: { kind: 'message', message: { role: 'tool', tool_call_id: 'call_p9Gd3Hn6', content: quoteObservation.ok } },
    },
    {
      from: 'modelo',
      to: 'usuario',
      title: 'El modelo responde sin inventar',
      note: 'No promete un envío urgente que el servidor no ofrece.',
      body: {
        kind: 'message',
        message: {
          role: 'assistant',
          content:
            'No tengo tarifa de envío urgente. El envío estándar de Zaragoza a Valencia cuesta 6,90 € y tarda 2 días laborables.',
        },
      },
    },
  ],
}

const versionScenario: Scenario = {
  id: 'version',
  label: 'Versión no soportada',
  summary:
    'Un cliente mal configurado declara una revisión que el servidor no implementa. Lo resuelve el cliente, sin que el modelo intervenga.',
  steps: [
    {
      from: 'cliente',
      to: 'servidor',
      title: 'El cliente pide la lista declarando la revisión 2025-11-25',
      note: 'Es una configuración antigua. En 2025-11-25 la conexión empezaba con un handshake initialize, y este servidor solo implementa 2026-07-28.',
      body: {
        kind: 'json',
        value: request(1, 'tools/list', {}, '2025-11-25'),
        highlight: { kind: 'contains', text: 'protocolVersion' },
      },
    },
    {
      from: 'servidor',
      to: 'cliente',
      title: 'Error de protocolo: -32022',
      note: 'UnsupportedProtocolVersionError. data.supported dice qué versiones acepta el servidor y data.requested, cuál se pidió.',
      body: {
        kind: 'json',
        value: {
          jsonrpc: '2.0',
          id: 1,
          error: {
            code: -32_022,
            message: 'Unsupported protocol version',
            data: { supported: [PROTOCOL_VERSION], requested: '2025-11-25' },
          },
        },
        highlight: { kind: 'contains', text: '"supported"' },
      },
    },
    {
      from: 'cliente',
      to: 'servidor',
      title: 'El cliente repite la petición con una versión de la lista',
      note: 'La especificación pide elegir una versión de supported y reintentar, o avisar al usuario si no hay ninguna en común.',
      body: {
        kind: 'json',
        value: request(2, 'tools/list', {}),
        highlight: { kind: 'contains', text: 'protocolVersion' },
      },
    },
    {
      from: 'servidor',
      to: 'cliente',
      title: 'El servidor describe sus herramientas',
      note: 'A partir de aquí todo sigue como en la llamada correcta. El error venía de una petición del propio cliente, que lo ha resuelto solo sin que el modelo se entere.',
      body: { kind: 'json', value: result(2, { tools: [mcpTool], ttlMs: 300_000, cacheScope: 'public' }) },
    },
  ],
}

export const scenarios: Array<Scenario> = [correctScenario, toolErrorScenario, unknownToolScenario, versionScenario]
