/**
 * Recorta el historial para que quepa en la ventana. Esta primera versión se
 * queda con los mensajes más recientes que caben, y parece funcionar hasta que
 * la conversación es larga o usa herramientas. Los tests te dirán qué falla.
 *
 * @param {object[]} messages Conversación en formato Chat Completions:
 *   { role: 'system' | 'user' | 'assistant' | 'tool', content, tool_calls?, tool_call_id? }.
 * @param {number} maxTokens Tokens máximos de la entrada, prompt de sistema incluido.
 * @param {(message: object) => number} countTokens Tokens de un mensaje.
 * @returns {object[]} Los mensajes que se envían, en el mismo orden.
 */
function trimHistory(messages, maxTokens, countTokens) {
  const kept = []
  let used = 0
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const tokens = countTokens(messages[index])
    if (used + tokens > maxTokens) {
      break
    }
    kept.unshift(messages[index])
    used += tokens
  }
  return kept
}
