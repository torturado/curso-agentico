/**
 * Bucle de agente con las garantías que debe dar un harness:
 * siempre termina, nunca se cae por una herramienta y cada error vuelve al
 * modelo como observación para que pueda corregirse.
 */
async function runAgent({ model, tools, messages, maxSteps }) {
  // Copia: el historial de quien llama no debe cambiar por debajo.
  const history = [...messages]
  for (let step = 0; step < maxSteps; step += 1) {
    const reply = await model.chat(history)
    history.push(reply)
    const calls = reply.tool_calls ?? []
    if (calls.length === 0) {
      return { status: 'completed', answer: reply.content, messages: history }
    }
    // Todas las llamadas de la respuesta se contestan antes de volver al modelo.
    for (const call of calls) {
      const content = await runTool(tools, call)
      history.push({ role: 'tool', tool_call_id: call.id, content })
    }
  }
  return { status: 'max_steps', answer: null, messages: history }
}

async function runTool(tools, call) {
  const name = call.function.name
  // Object.hasOwn evita tratar "constructor" o "toString" como herramientas.
  if (!Object.hasOwn(tools, name) || typeof tools[name] !== 'function') {
    return `Error: la herramienta "${name}" no existe. Disponibles: ${Object.keys(tools).join(', ')}.`
  }
  let args
  try {
    args = JSON.parse(call.function.arguments)
  } catch (error) {
    return `Error: arguments no es JSON válido (${error.message}). Repite la llamada con JSON válido.`
  }
  try {
    const result = await tools[name](args)
    return typeof result === 'string' ? result : JSON.stringify(result)
  } catch (error) {
    return `Error al ejecutar ${name}: ${error instanceof Error ? error.message : String(error)}`
  }
}
