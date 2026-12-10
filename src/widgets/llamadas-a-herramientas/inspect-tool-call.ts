import {
  describeError,
  invalidArgumentsObservation,
  malformedArgumentsObservation,
  parseArguments,
  toObservation,
  toolErrorObservation,
  unknownToolObservation,
  validateArguments,
} from '@/agent/tool-runtime'
import type { RegisteredTool } from '@/agent/tool-runtime'
import { isJsonObject } from '@/agent/types'
import type { JsonObject, ToolMessage } from '@/agent/types'

/**
 * A tool call as an API hands it to your code. Chat Completions, vLLM and the
 * Responses API send `arguments` as JSON text; Ollama's native /api/chat sends
 * it already decoded, as an object.
 */
export type ApiToolCall = {
  id: string
  type: 'function'
  function: { name: string; arguments: string | JsonObject }
}

export type StepStatus = 'ok' | 'fail' | 'skipped'

export type InspectionStep = {
  title: string
  status: StepStatus
  lines: Array<string>
}

export type Inspection = {
  steps: Array<InspectionStep>
  /** The message the harness appends to the history, exactly as the model will read it. */
  message: ToolMessage
}

function skipped(title: string): InspectionStep {
  return { title, status: 'skipped', lines: ['No se ejecuta: un paso anterior ha fallado.'] }
}

function withoutAccents(text: string): string {
  return text.normalize('NFD').replaceAll(/\p{Diacritic}/gu, '')
}

const TITLES = {
  lookup: 'Buscar la herramienta en el registro',
  parse: 'Leer arguments',
  validate: 'Validar contra el esquema (Ajv)',
  run: 'Ejecutar la herramienta',
}

/**
 * Runs one call through the same steps, in the same order and with the same
 * observation texts, as the harness in src/agent/harness.ts.
 */
export function inspectToolCall(call: ApiToolCall, tools: ReadonlyArray<RegisteredTool>): Inspection {
  const name = call.function.name
  const reply = (content: string): ToolMessage => ({ role: 'tool', tool_call_id: call.id, content })
  const registry = new Map(tools.map((tool) => [tool.schema.function.name, tool]))
  const tool = registry.get(name)

  if (!tool) {
    const lines = [`"${name}" no está en el registro.`]
    if (name in Object.prototype) {
      lines.push(
        `Con un objeto plano y tools[name], la búsqueda sí encontraría algo: Object.prototype.${name}, que todo objeto hereda, y el harness lo ejecutaría como si fuera una herramienta. Comprueba con Object.hasOwn o usa un Map.`,
      )
    }
    const nearMiss = [...registry.keys()].find((candidate) => withoutAccents(candidate) === withoutAccents(name))
    if (nearMiss && nearMiss !== name) {
      lines.push(`Se parece a ${nearMiss}, pero los nombres se comparan carácter a carácter.`)
    }
    return {
      steps: [
        { title: TITLES.lookup, status: 'fail', lines },
        skipped(TITLES.parse),
        skipped(TITLES.validate),
        skipped(TITLES.run),
      ],
      message: reply(unknownToolObservation(name, [...registry.keys()])),
    }
  }

  const lookup: InspectionStep = { title: TITLES.lookup, status: 'ok', lines: [`${name} está registrada.`] }
  let args: JsonObject
  let parse: InspectionStep
  const raw = call.function.arguments
  if (typeof raw === 'string') {
    const parsed = parseArguments({ id: call.id, type: 'function', function: { name, arguments: raw } })
    if (!parsed.ok) {
      return {
        steps: [
          lookup,
          { title: TITLES.parse, status: 'fail', lines: [parsed.error] },
          skipped(TITLES.validate),
          skipped(TITLES.run),
        ],
        message: reply(malformedArgumentsObservation(parsed.error)),
      }
    }
    args = parsed.args
    const fields = Object.keys(args).length
    parse = {
      title: TITLES.parse,
      status: 'ok',
      lines: [`JSON.parse devuelve un objeto con ${fields} ${fields === 1 ? 'campo' : 'campos'}.`],
    }
  } else {
    args = raw
    let naiveError = ''
    try {
      JSON.parse(String(raw))
    } catch (error) {
      naiveError = String(error)
    }
    parse = {
      title: TITLES.parse,
      status: 'ok',
      lines: [
        'Ya llega como objeto: se usa tal cual.',
        `Un harness que siempre hace JSON.parse fallaría aquí, porque el objeto se convierte antes en el texto "[object Object]": ${naiveError}`,
      ],
    }
  }

  const validation = validateArguments(tool.schema, args)
  if (!validation.ok) {
    return {
      steps: [lookup, parse, { title: TITLES.validate, status: 'fail', lines: validation.errors }, skipped(TITLES.run)],
      message: reply(invalidArgumentsObservation(name, validation.errors)),
    }
  }
  const validate: InspectionStep = {
    title: TITLES.validate,
    status: 'ok',
    lines: [`Cumple el esquema de ${name}.`],
  }

  try {
    const observation = toObservation(tool.run(args))
    return {
      steps: [lookup, parse, validate, { title: TITLES.run, status: 'ok', lines: [`Devuelve ${observation}`] }],
      message: reply(observation),
    }
  } catch (error) {
    const description = describeError(error)
    return {
      steps: [lookup, parse, validate, { title: TITLES.run, status: 'fail', lines: [`Lanza ${description}`] }],
      message: reply(toolErrorObservation(name, description)),
    }
  }
}

export type InspectorPreset = {
  id: string
  label: string
  name: string
  argumentsText: string
  argumentsAsObject: boolean
  /** Where this output comes from in real use. */
  note: string
}

const validText = '{"origen":"Zaragoza","destino":"Valencia","peso_kg":2.4}'

export const inspectorPresets: Array<InspectorPreset> = [
  {
    id: 'valida',
    label: 'Válida',
    name: 'cotizar_envio',
    argumentsText: validText,
    argumentsAsObject: false,
    note: 'Lo que esperas: el nombre exacto y unos argumentos que cumplen el esquema.',
  },
  {
    id: 'json-roto',
    label: 'JSON mal formado',
    name: 'cotizar_envio',
    argumentsText: '{"origen":"Zaragoza","destino":"Valencia","peso_kg":2,4}',
    argumentsAsObject: false,
    note: 'Coma decimal sin comillas: para JSON, 2,4 son dos valores y el objeto queda roto.',
  },
  {
    id: 'falta-campo',
    label: 'Falta un campo',
    name: 'cotizar_envio',
    argumentsText: '{"origen":"Zaragoza","destino":"Valencia"}',
    argumentsAsObject: false,
    note: 'Falta peso_kg, que es obligatorio.',
  },
  {
    id: 'tipo',
    label: 'Texto en vez de número',
    name: 'cotizar_envio',
    argumentsText: '{"origen":"Zaragoza","destino":"Valencia","peso_kg":"2,4 kg"}',
    argumentsAsObject: false,
    note: 'El peso copiado tal como lo escribe el usuario: con coma decimal y con la unidad.',
  },
  {
    id: 'desconocida',
    label: 'Herramienta que no existe',
    name: 'cotizar_envío',
    argumentsText: validText,
    argumentsAsObject: false,
    note: 'Una tilde de más: cotizar_envío no es cotizar_envio.',
  },
  {
    id: 'campo-extra',
    label: 'Campo de más',
    name: 'cotizar_envio',
    argumentsText: '{"origen":"Zaragoza","destino":"Valencia","peso_kg":2.4,"urgente":true}',
    argumentsAsObject: false,
    note: 'urgente no está en el esquema, y el esquema dice additionalProperties: false.',
  },
  {
    id: 'constructor',
    label: 'constructor',
    name: 'constructor',
    argumentsText: '{}',
    argumentsAsObject: false,
    note: 'Un nombre que no está en tu registro, pero que todo objeto de JavaScript tiene.',
  },
  {
    id: 'objeto',
    label: 'arguments como objeto',
    name: 'cotizar_envio',
    argumentsText: validText,
    argumentsAsObject: true,
    note: 'La API nativa de Ollama (/api/chat) entrega arguments ya decodificado, como objeto, no como texto JSON.',
  },
]

/** Names offered in the editor: the two registered tools and three that are not. */
export const callableNames = ['cotizar_envio', 'buscar_ultimo_pedido', 'cotizar_envío', 'constructor', 'toString']

/** Builds the call the API would deliver, or null when the combination cannot happen. */
export function buildApiCall(name: string, argumentsText: string, asObject: boolean): ApiToolCall | null {
  const id = 'call_q8Zt2LmV4xR1'
  if (!asObject) {
    return { id, type: 'function', function: { name, arguments: argumentsText } }
  }
  try {
    const value: unknown = JSON.parse(argumentsText)
    return isJsonObject(value) ? { id, type: 'function', function: { name, arguments: value } } : null
  } catch {
    return null
  }
}
