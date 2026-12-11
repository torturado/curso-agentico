/**
 * Bucle de agente mínimo. Esta primera versión funciona cuando todo sale bien,
 * pero tiene varios fallos típicos de harness. Los tests te dirán cuáles.
 *
 * @param {object} options
 * @param {{ chat: (messages: object[]) => Promise<object> }} options.model
 *   Devuelve un mensaje { role: 'assistant', content, tool_calls? }.
 * @param {Record<string, (args: object) => unknown>} options.tools
 *   Funciones disponibles, por nombre. Pueden ser async y pueden lanzar errores.
 * @param {object[]} options.messages Historial inicial (system + user).
 * @param {number} options.maxSteps Máximo de llamadas al modelo.
 * @returns {Promise<{ status: 'completed' | 'max_steps', answer: string | null, messages: object[] }>}
 */
async function runAgent({ model, tools, messages, maxSteps }) {
  const history = messages
  while (true) {
    const reply = await model.chat(history)
    history.push(reply)
    if (!reply.tool_calls || reply.tool_calls.length === 0) {
      return { status: 'completed', answer: reply.content, messages: history }
    }
    for (const call of reply.tool_calls) {
      const tool = tools[call.function.name]
      const result = await tool(call.function.arguments)
      history.push({ role: 'tool', tool_call_id: call.id, content: result })
    }
  }
}
