import { toObservation } from '@/agent/tool-runtime'
import type { RegisteredTool } from '@/agent/tool-runtime'
import type { JsonObject } from '@/agent/types'
import { buildShippingSession } from '@/widgets/harness/shipping-session'

/**
 * One call in the course's shipping world, shared by the module's widgets:
 * the same tools, prompt and question as the module 4 simulator.
 */
const session = buildShippingSession({ ratesServiceDown: false })
const sessionWithRatesDown = buildShippingSession({ ratesServiceDown: true })

function findTool(tools: Array<RegisteredTool>, name: string): RegisteredTool {
  const tool = tools.find((candidate) => candidate.schema.function.name === name)
  if (!tool) {
    throw new Error(`La sesión de envíos no tiene la herramienta ${name}.`)
  }
  return tool
}

export const SYSTEM_PROMPT = session.system

export const USER_QUESTION = '¿Cuánto cuesta enviar mi pedido P-88213, de 2,4 kg, de Zaragoza a Valencia?'

/** The registry a harness for this assistant would hold. */
export const shippingTools: Array<RegisteredTool> = session.tools

export const quoteTool = findTool(session.tools, 'cotizar_envio')

export const QUOTE_ARGUMENTS: JsonObject = { origen: 'Zaragoza', destino: 'Valencia', peso_kg: 2.4 }

export type ResultKind = 'ok' | 'error'

/** What cotizar_envio returns for QUOTE_ARGUMENTS, serialised as the harness sends it. */
export const quoteObservation = {
  ok: toObservation(quoteTool.run(QUOTE_ARGUMENTS)),
  error: toObservation(findTool(sessionWithRatesDown.tools, 'cotizar_envio').run(QUOTE_ARGUMENTS)),
} satisfies { [kind in ResultKind]: string }
