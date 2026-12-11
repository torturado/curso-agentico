/**
 * Ejecuta una llamada a herramienta escrita por el modelo y devuelve el mensaje
 * tool que el harness añadirá al historial. Esta primera versión funciona cuando
 * todo va bien, pero lanza excepciones y deja pasar llamadas que no debería. Los
 * tests te dirán cuáles.
 *
 * @param {{ id: string, type: 'function', function: { name: string, arguments: string } }} call
 *   La llamada tal como llega de la API: arguments es texto JSON.
 * @param {Record<string, { parameters: object, run: (args: object) => unknown }>} registry
 *   Herramientas por nombre. parameters es el JSON Schema de sus argumentos;
 *   run puede ser async y puede lanzar errores.
 * @returns {Promise<{ role: 'tool', tool_call_id: string, content: string }>}
 */
async function executeToolCall(call, registry) {
  const tool = registry[call.function.name]
  if (!tool) {
    return { role: 'tool', tool_call_id: call.id, content: `No existe la herramienta ${call.function.name}.` }
  }

  const args = JSON.parse(call.function.arguments)
  for (const field of tool.parameters.required ?? []) {
    if (!(field in args)) {
      return { role: 'tool', tool_call_id: call.id, content: `Falta el campo ${field}.` }
    }
  }

  try {
    const result = tool.run(args)
    return { role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) }
  } catch (error) {
    return { role: 'tool', tool_call_id: call.id, content: `Error: ${error.message}` }
  }
}
