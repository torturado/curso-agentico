/**
 * Ejecuta una tool call del modelo y devuelve siempre un mensaje tool. Nunca
 * lanza: cada fallo se convierte en un texto que dice qué ha ido mal, para que
 * el modelo pueda corregir la llamada en el paso siguiente.
 */
async function executeToolCall(call, registry) {
  const name = call.function.name
  const reply = (content) => ({ role: 'tool', tool_call_id: call.id, content })

  // registry[name] también encontraría "constructor" o "toString", heredados de Object.prototype.
  if (!Object.hasOwn(registry, name)) {
    const available = Object.keys(registry).join(', ')
    return reply(`Error: la herramienta "${name}" no existe. Herramientas disponibles: ${available}.`)
  }
  const tool = registry[name]

  let args
  try {
    args = JSON.parse(call.function.arguments)
  } catch (error) {
    return reply(`Error: arguments no es JSON válido (${error.message}). Vuelve a llamar a ${name} con JSON válido.`)
  }
  if (typeof args !== 'object' || args === null || Array.isArray(args)) {
    return reply(`Error: arguments debe ser un objeto JSON con los parámetros de ${name}.`)
  }

  const problem = findProblem(args, tool.parameters)
  if (problem) {
    return reply(
      `Error: argumentos no válidos para ${name}: ${problem}. Corrige los argumentos y vuelve a llamar a la herramienta.`,
    )
  }

  try {
    // await también captura los errores de las herramientas async.
    const result = await tool.run(args)
    return reply(typeof result === 'string' ? result : JSON.stringify(result ?? null))
  } catch (error) {
    const description = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    return reply(`Error al ejecutar ${name}: ${description}`)
  }
}

/** Devuelve el primer problema de args frente al esquema, o null si no hay ninguno. */
function findProblem(args, schema) {
  const properties = schema.properties ?? {}
  for (const field of schema.required ?? []) {
    if (!Object.hasOwn(args, field)) {
      return `falta el campo obligatorio "${field}"`
    }
  }
  for (const [field, value] of Object.entries(args)) {
    if (!Object.hasOwn(properties, field)) {
      if (schema.additionalProperties === false) {
        return `campo no permitido "${field}"`
      }
      continue
    }
    const expected = properties[field].type
    if (expected && !hasType(value, expected)) {
      return `${field} debe ser de tipo ${expected}`
    }
  }
  return null
}

function hasType(value, type) {
  switch (type) {
    case 'string':
      return typeof value === 'string'
    case 'number':
      return typeof value === 'number'
    case 'integer':
      return Number.isInteger(value)
    case 'boolean':
      return typeof value === 'boolean'
    case 'array':
      return Array.isArray(value)
    case 'object':
      return typeof value === 'object' && value !== null && !Array.isArray(value)
    default:
      return true
  }
}
