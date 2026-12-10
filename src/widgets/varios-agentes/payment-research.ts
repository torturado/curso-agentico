import type { AssistantMessage, ChatMessage, JsonObject, ToolCall, ToolMessage, ToolSchema } from '@/agent/types'

/**
 * A scripted research task: compare three payment gateways for an online shop
 * in Spain, either with one agent or with an orchestrator and three subagents.
 * Gateways, websites and prices are invented for the course (".example" domains).
 * The script decides what each agent writes; every message, tool definition and
 * tool result is a real Chat Completions payload, so token counts are real too.
 */

export type Architecture = 'single' | 'orchestrator'
export type Handoff = 'transcript' | 'brief'
export type ResultFormat = 'transcript' | 'structured'
export type Schedule = 'parallel' | 'sequential'

export type SimulationConfig = {
  architecture: Architecture
  /** What each subagent receives: the whole chat, or a focused brief written by the orchestrator. */
  handoff: Handoff
  /** What each subagent returns: its whole message history, or its final structured answer. */
  result: ResultFormat
  schedule: Schedule
}

export type GatewayId = 'alba' | 'brisa' | 'cierzo'
export type AgentId = 'unico' | 'orquestador' | GatewayId

export type ModelStep = {
  kind: 'model'
  messages: Array<ChatMessage>
  tools: Array<ToolSchema>
  reply: AssistantMessage
}
export type ToolStep = { kind: 'tool'; call: ToolCall; result: ToolMessage; seconds: number }
export type DelegateStep = {
  kind: 'delegate'
  calls: Array<{ call: ToolCall; agent: GatewayId; result: ToolMessage }>
}
export type AgentStep = ModelStep | ToolStep | DelegateStep

export type AgentRun = {
  id: AgentId
  label: string
  model: string
  toolNames: Array<string>
  steps: Array<AgentStep>
}

export type Simulation = {
  agents: Array<AgentRun>
  answer: string
  /** True when every figure in the answer comes from the gateways' current official pages. */
  correct: boolean
}

const ORDERS_PER_MONTH = 400
const AVERAGE_TICKET_EUR = 45
export const SEARCH_SECONDS = 2
export const READ_SECONDS = 4

type Terms = {
  name: string
  percent: number
  fixedEur: number
  monthlyEur: number
  bizum: boolean | null
  payoutDays: number | null
}

type Page = { url: string; title: string; date: string; text: string; terms: Terms }

type Gateway = {
  id: GatewayId
  name: string
  query: string
  official: Page
  /** Search results in ranking order; the first one is what an agent without a source rule reads. */
  ranking: Array<Page | { url: string; title: string; date: string; snippet: string }>
}

const albaOfficial: Page = {
  url: 'https://alba.example/tarifas',
  title: 'Tarifas | Alba Pagos',
  date: '2026-10-02',
  text: 'Alba Pagos. Tarifas para tiendas online en España, actualizadas el 2 de octubre de 2026. Cobros con tarjeta europea de consumo: 1,4 % + 0,25 € por operación. Tarjetas de empresa o de fuera del Espacio Económico Europeo: 2,9 % + 0,25 €. Cuota mensual: 0 €, sin permanencia ni coste de alta. Métodos de pago: tarjeta, monederos móviles y Bizum. El dinero llega a tu cuenta 2 días hábiles después de cada cobro. Devoluciones sin coste; la comisión del cobro original no se devuelve. Disputas: 15 € cada una.',
  terms: { name: 'Alba', percent: 1.4, fixedEur: 0.25, monthlyEur: 0, bizum: true, payoutDays: 2 },
}

const brisaOfficial: Page = {
  url: 'https://brisa.example/precios',
  title: 'Precios para comercio electrónico | Brisa',
  date: '2026-09-01',
  text: 'Brisa. Precios para comercio electrónico, vigentes desde el 1 de septiembre de 2026. Tarjetas europeas: 1,2 % + 0,30 € por cobro. Tarjetas internacionales: 3,1 % + 0,30 €. Plan Tienda: 19 € al mes, con conciliación y antifraude incluidos. Métodos de pago: tarjeta y monederos móviles; Bizum todavía no está disponible. Abono el día hábil siguiente al cobro. Disputas: 12 € cada una.',
  terms: { name: 'Brisa', percent: 1.2, fixedEur: 0.3, monthlyEur: 19, bizum: false, payoutDays: 1 },
}

const cierzoOfficial: Page = {
  url: 'https://cierzo.example/tarifas',
  title: 'Tarifas | Cierzo',
  date: '2026-11-03',
  text: 'Cierzo. Tarifas vigentes, actualizadas el 3 de noviembre de 2026. Tarjeta europea: 0,9 % + 0,20 € por cobro. Resto de tarjetas: 2,5 % + 0,20 €. Cuota mensual: 25 €, con TPV virtual y enlaces de pago incluidos. Acepta Bizum. Abono en 3 días hábiles. Disputas: 10 € cada una.',
  terms: { name: 'Cierzo', percent: 0.9, fixedEur: 0.2, monthlyEur: 25, bizum: true, payoutDays: 3 },
}

const cierzoOldPost: Page = {
  url: 'https://pagosaldia.example/2023/03/cierzo-sube-comisiones',
  title: 'Cierzo sube sus comisiones al 2,5 % | Pagos al Día',
  date: '2023-03-14',
  text: 'Pagos al Día, 14 de marzo de 2023. Cierzo sube sus comisiones: desde abril cobrará un 2,5 % + 0,20 € por operación con cualquier tarjeta y mantiene su cuota de 25 € al mes. Es la tercera subida desde 2021. La empresa dice que estudia añadir Bizum más adelante. Otras noticias de la semana: dos bancos amplían el horario de las transferencias inmediatas.',
  terms: { name: 'Cierzo', percent: 2.5, fixedEur: 0.2, monthlyEur: 25, bizum: false, payoutDays: null },
}

const comparisonSite = {
  url: 'https://comparapagos.example/pasarelas-2024',
  title: 'Las mejores pasarelas de pago de 2024 | ComparaPagos',
  date: '2024-05-20',
  snippet: 'Analizamos diez pasarelas para pymes: comisiones, cuotas y plazos de abono…',
}

const gateways: Array<Gateway> = [
  {
    id: 'alba',
    name: 'Alba',
    query: 'Alba pasarela de pago tarifas tienda online',
    official: albaOfficial,
    ranking: [albaOfficial, comparisonSite],
  },
  {
    id: 'brisa',
    name: 'Brisa',
    query: 'Brisa pasarela de pago precios tienda online',
    official: brisaOfficial,
    ranking: [brisaOfficial, comparisonSite],
  },
  {
    id: 'cierzo',
    name: 'Cierzo',
    query: 'Cierzo pasarela de pago tarifas tienda online',
    official: cierzoOfficial,
    ranking: [cierzoOldPost, cierzoOfficial, comparisonSite],
  },
]

function isPage(entry: Gateway['ranking'][number]): entry is Page {
  return 'terms' in entry
}

function snippetOf(entry: Gateway['ranking'][number]): string {
  return isPage(entry) ? `${entry.text.slice(0, 110)}…` : entry.snippet
}

// Tools

const searchTool: ToolSchema = {
  type: 'function',
  function: {
    name: 'buscar_web',
    description:
      'Busca en la web y devuelve los primeros resultados, cada uno con título, URL, fecha de publicación y un fragmento.',
    parameters: {
      type: 'object',
      properties: { consulta: { type: 'string', description: 'Lo que quieres buscar.' } },
      required: ['consulta'],
      additionalProperties: false,
    },
  },
}

const readTool: ToolSchema = {
  type: 'function',
  function: {
    name: 'leer_pagina',
    description: 'Descarga una página web y devuelve su título, su fecha y su texto.',
    parameters: {
      type: 'object',
      properties: { url: { type: 'string', description: 'URL completa de la página.' } },
      required: ['url'],
      additionalProperties: false,
    },
  },
}

/** With a brief, the orchestrator's tool takes the brief's fields; the tool description is the subagent's contract. */
export const briefDelegateTool: ToolSchema = {
  type: 'function',
  function: {
    name: 'investigar_pasarela',
    description:
      'Lanza un subagente que investiga UNA pasarela de pago para una tienda online en España y devuelve un JSON con: comision_tarjeta_europea, cuota_mensual_eur, bizum, abono_dias_habiles, fuente, fecha_fuente y sin_confirmar. El subagente solo ve lo que le pasas en los argumentos. Llámala una vez por pasarela; las llamadas pueden ir en paralelo.',
    parameters: {
      type: 'object',
      properties: {
        pasarela: { type: 'string', description: 'Nombre de la pasarela, por ejemplo "Alba".' },
        objetivo: { type: 'string', description: 'Para qué sirve la investigación y qué datos de la tienda importan.' },
        preguntas: {
          type: 'array',
          items: { type: 'string' },
          description: 'Los datos concretos que hay que encontrar.',
        },
        fuentes: { type: 'string', description: 'Qué fuentes valen y qué hacer si un dato no aparece.' },
        limites: { type: 'string', description: 'Lo que el subagente no debe hacer.' },
      },
      required: ['pasarela', 'objetivo', 'preguntas', 'fuentes', 'limites'],
      additionalProperties: false,
    },
  },
}

const transcriptDelegateTool: ToolSchema = {
  type: 'function',
  function: {
    name: 'investigar_pasarela',
    description:
      'Lanza un subagente que investiga una pasarela de pago. El subagente recibe toda esta conversación. Llámala una vez por pasarela.',
    parameters: {
      type: 'object',
      properties: { pasarela: { type: 'string', description: 'Nombre de la pasarela, por ejemplo "Alba".' } },
      required: ['pasarela'],
      additionalProperties: false,
    },
  },
}

// Prompts and the chat so far

const SINGLE_SYSTEM =
  'Eres el asistente de operaciones de una tienda online española de material de montaña. Usa buscar_web y leer_pagina para consultar datos actuales. Responde en español, con datos que puedas atribuir a una fuente.'

const ORCHESTRATOR_SYSTEM =
  'Eres el asistente de operaciones de una tienda online española de material de montaña. Para investigar pasarelas de pago, lanza un subagente por pasarela con investigar_pasarela y después compara sus resultados. Responde en español, con datos que puedas atribuir a una fuente.'

const SUBAGENT_SYSTEM =
  'Eres un subagente de investigación. Investigas una sola pasarela de pago con buscar_web y leer_pagina. Cuando tengas los datos, responde solo con un objeto JSON con estas claves: pasarela, comision_tarjeta_europea (texto, por ejemplo "1,4 % + 0,25 €"), cuota_mensual_eur (número), bizum (true, false o null si no consta), abono_dias_habiles (número o null), fuente (URL de la página de la que salen los datos), fecha_fuente y sin_confirmar (lista de lo que no has podido confirmar).'

const chat: Array<ChatMessage> = [
  { role: 'user', content: 'Buenos días. ¿Cuántos pedidos tenemos pendientes de envío hoy?' },
  {
    role: 'assistant',
    content:
      'Hay 14 pedidos pendientes de envío: 9 salen de Zaragoza y 5 de Valencia. El más antiguo es de ayer a las 18:40.',
  },
  { role: 'user', content: '¿Cuánto cuesta enviar el pedido P-88213 a Valencia?' },
  {
    role: 'assistant',
    content:
      'El pedido P-88213 pesa 2,4 kg y sale del almacén de Zaragoza. Enviarlo a Valencia cuesta 6,90 € y tarda 2 días laborables.',
  },
  { role: 'user', content: '¿Y a Bilbao?' },
  { role: 'assistant', content: 'A Bilbao costaría 7,40 € y tardaría 3 días laborables.' },
  {
    role: 'user',
    content:
      'Escríbeme la descripción de las botas Pirineo GTX para la ficha de producto: membrana impermeable, suela de goma de 5 mm de taco, 640 g por bota en la talla 42.',
  },
  {
    role: 'assistant',
    content:
      'Botas Pirineo GTX. Pensadas para rutas de varios días por terreno de montaña. La membrana impermeable y transpirable mantiene el pie seco con lluvia y barro sin cocerlo en las subidas. La suela de goma, con tacos de 5 mm, agarra en roca mojada y en pendientes de tierra suelta, y la puntera reforzada protege de piedras y raíces. Pesan 640 g por bota en la talla 42, ligeras para su categoría. El collarín acolchado y los ganchos de cierre rápido permiten ajustar el tobillo sin quitarse los guantes. Recomendamos elegir tu talla habitual y probarlas con el calcetín de montaña que vayas a usar.',
  },
  {
    role: 'user',
    content: 'Nos preguntan si se pueden devolver unas botas que ya se han usado una vez. ¿Qué dice nuestra política?',
  },
  {
    role: 'assistant',
    content:
      'La política admite devoluciones en 30 días si el producto está sin usar y con su etiqueta. Unas botas usadas no entran; si tienen un defecto, se puede tramitar por garantía.',
  },
  {
    role: 'user',
    content:
      'Vale. Otra cosa: queremos cambiar de pasarela de pago porque la actual nos cobra mucho. Cobramos unos 400 pedidos al mes, con un ticket medio de 45 €. Casi todo se paga con tarjeta española y cada vez se pide más Bizum. También vendemos algo a Andorra.',
  },
  {
    role: 'assistant',
    content:
      'Entendido: unos 400 cobros al mes de 45 € de media, casi todos con tarjeta española, y cada vez más demanda de Bizum. ¿Quieres que compare algunas pasarelas?',
  },
  {
    role: 'user',
    content:
      'Sí. Compara Alba, Brisa y Cierzo: comisión con tarjeta, si aceptan Bizum y en cuántos días nos abonan el dinero. Dime cuál me sale más barata al mes.',
  },
]

// Helpers

function callTool(id: string, name: string, args: JsonObject): ToolCall {
  return { id, type: 'function', function: { name, arguments: JSON.stringify(args) } }
}

function formatNumber(value: number, minimumFractionDigits = 0): string {
  return value.toLocaleString('es-ES', { minimumFractionDigits, maximumFractionDigits: 2 })
}

function feeText(terms: Terms): string {
  return `${formatNumber(terms.percent)} % + ${formatNumber(terms.fixedEur, 2)} €`
}

function monthlyCost(terms: Terms): number {
  return ORDERS_PER_MONTH * ((AVERAGE_TICKET_EUR * terms.percent) / 100 + terms.fixedEur) + terms.monthlyEur
}

function structuredResult(page: Page): JsonObject {
  const { terms } = page
  return {
    pasarela: terms.name,
    comision_tarjeta_europea: feeText(terms),
    cuota_mensual_eur: terms.monthlyEur,
    bizum: terms.bizum,
    abono_dias_habiles: terms.payoutDays,
    fuente: page.url,
    fecha_fuente: page.date,
    sin_confirmar: terms.payoutDays === null ? ['abono_dias_habiles'] : [],
  }
}

function brief(gateway: Gateway): JsonObject {
  return {
    pasarela: gateway.name,
    objetivo: `Condiciones actuales de ${gateway.name} para una tienda online española con unos 400 cobros al mes de 45 € de media, casi todos con tarjeta española.`,
    preguntas: [
      'Comisión por cobro con tarjeta europea de consumo',
      'Cuota mensual',
      '¿Acepta Bizum?',
      'Días hábiles hasta el abono',
    ],
    fuentes:
      'Solo la web oficial de la pasarela. Si un dato no aparece allí, déjalo en null y anótalo en sin_confirmar.',
    limites: 'No compares con otras pasarelas ni recomiendes nada: eso lo hace el orquestador.',
  }
}

function composeAnswer(pages: Array<Page>): string {
  const ranked = [...pages].sort((a, b) => monthlyCost(a.terms) - monthlyCost(b.terms))
  const lines = ranked.map((page, index) => {
    const { terms } = page
    const quota = terms.monthlyEur === 0 ? 'sin cuota' : `y ${formatNumber(terms.monthlyEur)} € de cuota`
    const bizum = terms.bizum === null ? 'Bizum sin confirmar' : terms.bizum ? 'Acepta Bizum' : 'No acepta Bizum'
    const payout =
      terms.payoutDays === null
        ? 'plazo de abono sin confirmar'
        : `abona en ${terms.payoutDays} ${terms.payoutDays === 1 ? 'día hábil' : 'días hábiles'}`
    return `${index + 1}. ${terms.name}: ${feeText(terms)} por cobro ${quota}, unos ${formatNumber(Math.round(monthlyCost(terms)))} € al mes. ${bizum}; ${payout}. Fuente: ${page.url} (${page.date}).`
  })
  const cheapest = ranked[0]?.terms
  const verdict = cheapest
    ? `Te sale más barata ${cheapest.name}${cheapest.bizum ? ', y acepta Bizum' : ''}.`
    : 'No he podido comparar las pasarelas.'
  return `Con ${ORDERS_PER_MONTH} cobros al mes de ${AVERAGE_TICKET_EUR} € de media, esto es lo que pagarías:\n${lines.join('\n')}\n${verdict}`
}

type Research = { steps: Array<AgentStep>; messages: Array<ChatMessage>; page: Page }

/**
 * One gateway's research loop: search, read one page, answer. `followSourceRule`
 * makes the agent read the official page instead of the top search result.
 */
function research(
  gateway: Gateway,
  start: Array<ChatMessage>,
  tools: Array<ToolSchema>,
  idPrefix: string,
  followSourceRule: boolean,
  finish: ((page: Page) => AssistantMessage) | null,
): Research {
  const messages = [...start]
  const steps: Array<AgentStep> = []

  const searchCall = callTool(`call_${idPrefix}_buscar`, 'buscar_web', { consulta: gateway.query })
  const searchReply: AssistantMessage = {
    role: 'assistant',
    content: `Busco las tarifas de ${gateway.name}.`,
    tool_calls: [searchCall],
  }
  steps.push({ kind: 'model', messages: [...messages], tools, reply: searchReply })
  const searchResult: ToolMessage = {
    role: 'tool',
    tool_call_id: searchCall.id,
    content: JSON.stringify({
      resultados: gateway.ranking.map((entry) => ({
        titulo: entry.title,
        url: entry.url,
        fecha: entry.date,
        fragmento: snippetOf(entry),
      })),
    }),
  }
  steps.push({ kind: 'tool', call: searchCall, result: searchResult, seconds: SEARCH_SECONDS })
  messages.push(searchReply, searchResult)

  const firstResult = gateway.ranking[0]
  const page = followSourceRule || !firstResult || !isPage(firstResult) ? gateway.official : firstResult
  const readCall = callTool(`call_${idPrefix}_leer`, 'leer_pagina', { url: page.url })
  const readReply: AssistantMessage = {
    role: 'assistant',
    content: followSourceRule ? 'Solo vale la web oficial: leo su página de tarifas.' : 'Leo el primer resultado.',
    tool_calls: [readCall],
  }
  steps.push({ kind: 'model', messages: [...messages], tools, reply: readReply })
  const readResult: ToolMessage = {
    role: 'tool',
    tool_call_id: readCall.id,
    content: JSON.stringify({ url: page.url, titulo: page.title, fecha: page.date, texto: page.text }),
  }
  steps.push({ kind: 'tool', call: readCall, result: readResult, seconds: READ_SECONDS })
  messages.push(readReply, readResult)

  if (finish) {
    const final = finish(page)
    steps.push({ kind: 'model', messages: [...messages], tools, reply: final })
    messages.push(final)
  }
  return { steps, messages, page }
}

function simulateSingle(): Simulation {
  const tools = [searchTool, readTool]
  let messages: Array<ChatMessage> = [{ role: 'system', content: SINGLE_SYSTEM }, ...chat]
  const steps: Array<AgentStep> = []
  const pages: Array<Page> = []
  for (const gateway of gateways) {
    // The single agent has no source rule, like the chat it works from.
    const run = research(gateway, messages, tools, `unico_${gateway.id}`, false, null)
    steps.push(...run.steps)
    messages = run.messages
    pages.push(run.page)
  }
  const answer = composeAnswer(pages)
  steps.push({ kind: 'model', messages: [...messages], tools, reply: { role: 'assistant', content: answer } })
  return {
    agents: [
      {
        id: 'unico',
        label: 'Agente único',
        model: 'El más capaz que tengas',
        toolNames: ['buscar_web', 'leer_pagina'],
        steps,
      },
    ],
    answer,
    correct: pages.every((page) => gateways.some((gateway) => gateway.official === page)),
  }
}

function simulateOrchestrator(config: SimulationConfig): Simulation {
  const delegateTool = config.handoff === 'brief' ? briefDelegateTool : transcriptDelegateTool
  const orchestratorTools = [delegateTool]
  const subagentTools = [searchTool, readTool]
  const base: Array<ChatMessage> = [{ role: 'system', content: ORCHESTRATOR_SYSTEM }, ...chat]

  const calls = gateways.map((gateway) =>
    callTool(
      `call_orq_${gateway.id}`,
      'investigar_pasarela',
      config.handoff === 'brief' ? brief(gateway) : { pasarela: gateway.name },
    ),
  )
  const plan: AssistantMessage = {
    role: 'assistant',
    content: 'Lanzo un subagente por pasarela y comparo lo que devuelvan.',
    tool_calls: calls,
  }

  const subagents: Array<AgentRun> = []
  const delegated: DelegateStep['calls'] = []
  const pages: Array<Page> = []
  gateways.forEach((gateway, index) => {
    const call = calls[index]
    if (!call) {
      return
    }
    const start: Array<ChatMessage> =
      config.handoff === 'brief'
        ? [
            { role: 'system', content: SUBAGENT_SYSTEM },
            { role: 'user', content: JSON.stringify(brief(gateway), null, 2) },
          ]
        : [
            { role: 'system', content: SUBAGENT_SYSTEM },
            ...chat,
            { role: 'user', content: `Investiga la pasarela ${gateway.name}.` },
          ]
    const run = research(gateway, start, subagentTools, gateway.id, config.handoff === 'brief', (page) => ({
      role: 'assistant',
      content: JSON.stringify(structuredResult(page)),
    }))
    pages.push(run.page)
    const finalMessage = run.messages.at(-1)
    const returned =
      config.result === 'transcript' ? JSON.stringify(run.messages) : (finalMessage?.content ?? 'sin respuesta')
    delegated.push({
      call,
      agent: gateway.id,
      result: { role: 'tool', tool_call_id: call.id, content: returned },
    })
    subagents.push({
      id: gateway.id,
      label: `Subagente ${gateway.name}`,
      model: 'Uno más rápido y barato',
      toolNames: ['buscar_web', 'leer_pagina'],
      steps: run.steps,
    })
  })

  const answer = composeAnswer(pages)
  const afterDelegation: Array<ChatMessage> = [...base, plan, ...delegated.map((entry) => entry.result)]
  const orchestrator: AgentRun = {
    id: 'orquestador',
    label: 'Orquestador',
    model: 'El más capaz que tengas',
    toolNames: ['investigar_pasarela'],
    steps: [
      { kind: 'model', messages: base, tools: orchestratorTools, reply: plan },
      { kind: 'delegate', calls: delegated },
      {
        kind: 'model',
        messages: afterDelegation,
        tools: orchestratorTools,
        reply: { role: 'assistant', content: answer },
      },
    ],
  }
  return {
    agents: [orchestrator, ...subagents],
    answer,
    correct: pages.every((page) => gateways.some((gateway) => gateway.official === page)),
  }
}

export function simulate(config: SimulationConfig): Simulation {
  return config.architecture === 'single' ? simulateSingle() : simulateOrchestrator(config)
}

// Timing

export type Segment = { agent: AgentId; start: number; end: number; kind: 'model' | 'tool' | 'wait' }

export type TokenUsage = { input: number; output: number }

export type Timeline = { segments: Array<Segment>; total: number }

export type AgentUsage = {
  calls: number
  input: number
  output: number
  /** The largest single request this agent sent: its context window at its busiest. */
  largestRequest: number
}

/** Simulated latency of one model call: fixed overhead, reading the prompt and writing the reply. */
export function modelSeconds(usage: TokenUsage): number {
  return 0.5 + usage.input / 5000 + usage.output / 50
}

export function requestText(step: ModelStep): string {
  return JSON.stringify({ messages: step.messages, tools: step.tools })
}

export function replyText(step: ModelStep): string {
  return JSON.stringify(step.reply)
}

/**
 * Lays every step on a timeline. Subagents start when the orchestrator's
 * delegation step starts, all at once or one after another.
 */
export function buildTimeline(
  simulation: Simulation,
  schedule: Schedule,
  usageOf: (step: ModelStep) => TokenUsage,
): Timeline {
  const segments: Array<Segment> = []
  const byId = new Map(simulation.agents.map((agent) => [agent.id, agent]))

  const runAgent = (agent: AgentRun, start: number): number => {
    let clock = start
    for (const step of agent.steps) {
      if (step.kind === 'model') {
        const end = clock + modelSeconds(usageOf(step))
        segments.push({ agent: agent.id, start: clock, end, kind: 'model' })
        clock = end
      } else if (step.kind === 'tool') {
        segments.push({ agent: agent.id, start: clock, end: clock + step.seconds, kind: 'tool' })
        clock += step.seconds
      } else {
        const delegationStart = clock
        let end = clock
        for (const entry of step.calls) {
          const subagent = byId.get(entry.agent)
          if (!subagent) {
            continue
          }
          const subagentEnd = runAgent(subagent, schedule === 'parallel' ? delegationStart : end)
          end = Math.max(end, subagentEnd)
        }
        segments.push({ agent: agent.id, start: delegationStart, end, kind: 'wait' })
        clock = end
      }
    }
    return clock
  }

  const first = simulation.agents[0]
  const total = first ? runAgent(first, 0) : 0
  return { segments, total }
}

export function agentUsage(agent: AgentRun, usageOf: (step: ModelStep) => TokenUsage): AgentUsage {
  const usage: AgentUsage = { calls: 0, input: 0, output: 0, largestRequest: 0 }
  for (const step of agent.steps) {
    if (step.kind === 'model') {
      const tokens = usageOf(step)
      usage.calls += 1
      usage.input += tokens.input
      usage.output += tokens.output
      usage.largestRequest = Math.max(usage.largestRequest, tokens.input)
    }
  }
  return usage
}
