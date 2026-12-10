import Ajv from 'ajv'
import type { ErrorObject } from 'ajv'
import { isJsonObject } from './types'
import type { JsonObject, JsonValue, ToolCall, ToolSchema } from './types'

export type ToolImplementation = (args: JsonObject) => JsonValue

export type RegisteredTool = {
  schema: ToolSchema
  run: ToolImplementation
}

export type ParsedArguments = { ok: true; args: JsonObject } | { ok: false; error: string }

export type ValidationOutcome = { ok: true } | { ok: false; errors: Array<string> }

const ajv = new Ajv({ allErrors: true, strict: false })

/** `arguments` arrives as a JSON string; anything that is not an object is a malformed call. */
export function parseArguments(call: ToolCall): ParsedArguments {
  let value: unknown
  try {
    value = JSON.parse(call.function.arguments)
  } catch (error) {
    return { ok: false, error: `arguments no es JSON válido: ${String(error)}` }
  }
  if (!isJsonObject(value)) {
    return { ok: false, error: 'arguments debe ser un objeto JSON' }
  }
  return { ok: true, args: value }
}

function describeAjvError(error: ErrorObject): string {
  const field = error.instancePath === '' ? 'arguments' : error.instancePath.slice(1).replaceAll('/', '.')
  if (error.keyword === 'required') {
    return `falta el campo obligatorio "${String(error.params['missingProperty'])}"`
  }
  if (error.keyword === 'additionalProperties') {
    return `campo no permitido "${String(error.params['additionalProperty'])}"`
  }
  if (error.keyword === 'type') {
    return `${field} debe ser de tipo ${String(error.params['type'])}`
  }
  if (error.keyword === 'enum') {
    return `${field} debe ser uno de los valores permitidos`
  }
  return `${field} ${error.message ?? 'no es válido'}`
}

const validators = new WeakMap<ToolSchema, ReturnType<typeof ajv.compile>>()

export function validateArguments(schema: ToolSchema, args: JsonObject): ValidationOutcome {
  let validate = validators.get(schema)
  if (!validate) {
    validate = ajv.compile(schema.function.parameters)
    validators.set(schema, validate)
  }
  if (validate(args)) {
    return { ok: true }
  }
  return { ok: false, errors: (validate.errors ?? []).map(describeAjvError) }
}

/** Stable JSON for tool results, so identical results produce identical prompt bytes. */
export function toObservation(result: JsonValue): string {
  return typeof result === 'string' ? result : JSON.stringify(result)
}

/*
 * Observation texts for each failure. The harness and the widgets that show
 * single calls use the same wording, so a learner sees one message per failure.
 */
export function unknownToolObservation(name: string, available: ReadonlyArray<string>): string {
  return `Error: la herramienta "${name}" no existe. Herramientas disponibles: ${available.join(', ')}.`
}

export function malformedArgumentsObservation(parseError: string): string {
  return `Error: ${parseError}. Vuelve a llamar a la herramienta con JSON válido.`
}

export function invalidArgumentsObservation(name: string, errors: ReadonlyArray<string>): string {
  return `Error: argumentos no válidos para ${name}: ${errors.join('; ')}. Corrige los argumentos y vuelve a llamar a la herramienta.`
}

export function describeError(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error)
}

export function toolErrorObservation(name: string, description: string): string {
  return `Error al ejecutar ${name}: ${description}`
}
