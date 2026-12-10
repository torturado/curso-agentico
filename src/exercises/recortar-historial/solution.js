/**
 * Recorte de historial que respeta las reglas de la API: conserva el prompt de
 * sistema, se queda con el tramo final más largo que cabe y nunca separa una
 * llamada a herramienta de sus resultados.
 */
function trimHistory(messages, maxTokens, countTokens) {
  const hasSystem = messages[0]?.role === 'system'
  const system = hasSystem ? [messages[0]] : []
  const rest = hasSystem ? messages.slice(1) : messages.slice()

  // Un assistant con tool_calls y los mensajes tool que lo contestan forman un grupo.
  const groups = []
  for (const message of rest) {
    const last = groups.at(-1)
    const opener = last?.[0]
    const answersOpener =
      message.role === 'tool' && opener?.tool_calls?.some((call) => call.id === message.tool_call_id)
    if (answersOpener) {
      last.push(message)
    } else {
      groups.push([message])
    }
  }

  const size = (group) => group.reduce((sum, message) => sum + countTokens(message), 0)
  let used = size(system)
  let start = groups.length
  // Del final hacia atrás; el primer grupo que no cabe corta: nunca se salta para meter otro más antiguo.
  while (start > 0 && used + size(groups[start - 1]) <= maxTokens) {
    used += size(groups[start - 1])
    start -= 1
  }
  const kept = groups.slice(start).flat()

  // Sin la última pregunta del usuario, el modelo contestaría a otra cosa: mejor fallar y que decida quien llama.
  const lastUser = rest.findLastIndex((message) => message.role === 'user')
  if (used > maxTokens || (lastUser !== -1 && rest.length - kept.length > lastUser)) {
    throw new Error(
      `No caben el prompt de sistema y el último mensaje del usuario en ${maxTokens} tokens. Resume el historial o usa una ventana mayor.`,
    )
  }
  return [...system, ...kept]
}
