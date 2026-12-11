import type { AssistantMessage, ChatMessage, JsonObject, ToolMessage, ToolSchema } from '@/agent/types'

/**
 * Scripted runs of three reflection methods. The "model" is a fixed script, but
 * the Reflexion Actor is a function of its prompt: it writes the version of the
 * code that the lessons in its prompt lead to, and the Evaluator runs real tests
 * on that code in the browser.
 */

export type ReflectionMethod = 'reflexion' | 'self-refine' | 'critic'

export type TestResult = { input: string; expected: number | null; actual: number | null; passed: boolean }

export type ReflectionEvent =
  | { kind: 'request'; who: string; messages: Array<ChatMessage>; tools: Array<ToolSchema> }
  | { kind: 'reply'; who: string; message: AssistantMessage; format: 'code' | 'text' }
  | { kind: 'tool'; message: ToolMessage }
  | { kind: 'tests'; attempt: number; results: Array<TestResult> }
  | { kind: 'memory'; lesson: string; count: number }
  | { kind: 'note'; text: string }
  | { kind: 'end'; tone: 'ok' | 'warn' | 'fail'; text: string }

export const MAX_ATTEMPTS = 3

// Reflexion: an Actor writes code, an Evaluator runs tests, Self-Reflection writes a lesson.

const ACTOR_SYSTEM = 'Eres el Actor. Escribe en JavaScript la función que se te pide. Responde solo con el código.'

const TASK =
  'Escribe parsearPeso(texto). Recibe un peso escrito por un cliente, como «2,4 kg», «800 g» o «2.4», y devuelve los kilogramos como número. Si el texto no es un peso, devuelve null.'

const REFLECTION_SYSTEM =
  'Eres Self-Reflection. Lees el código de un intento y el resultado de sus tests. Escribe en dos o tres frases qué ha fallado y qué hay que hacer distinto en el siguiente intento. No escribas código.'

type Attempt = { code: string; run: (texto: string) => number | null; lesson: string }

/** Each version is what the Actor writes after reading the lessons that come before it. */
const attempts: Array<Attempt> = [
  {
    code: `function parsearPeso(texto) {
  const valor = Number.parseFloat(texto)
  return Number.isNaN(valor) ? null : valor
}`,
    run: (texto) => {
      const valor = Number.parseFloat(texto)
      return Number.isNaN(valor) ? null : valor
    },
    lesson:
      'Number.parseFloat se para en la coma: con «2,4 kg» devuelvo 2. Además no miro la unidad: con «800 g» devuelvo 800. En el siguiente intento cambio la coma decimal por un punto antes de convertir y divido entre 1000 cuando la unidad es g.',
  },
  {
    code: `function parsearPeso(texto) {
  const valor = Number.parseFloat(texto.replace(',', '.'))
  if (Number.isNaN(valor)) return null
  return texto.trim().endsWith('g') ? valor / 1000 : valor
}`,
    run: (texto) => {
      const valor = Number.parseFloat(texto.replace(',', '.'))
      if (Number.isNaN(valor)) {
        return null
      }
      return texto.trim().endsWith('g') ? valor / 1000 : valor
    },
    lesson:
      "Compruebo la unidad con endsWith('g'), pero «2,4 kg» también termina en g y lo divido entre 1000. Tengo que leer la unidad entera, kg o g, no la última letra.",
  },
  {
    code: `function parsearPeso(texto) {
  const partes = /^(\\d+(?:[.,]\\d+)?)\\s*(kg|g)?$/.exec(texto.trim())
  if (!partes) return null
  const valor = Number(partes[1].replace(',', '.'))
  return partes[2] === 'g' ? valor / 1000 : valor
}`,
    run: (texto) => {
      const partes = /^(\d+(?:[.,]\d+)?)\s*(kg|g)?$/.exec(texto.trim())
      if (!partes) {
        return null
      }
      const valor = Number((partes[1] ?? '').replace(',', '.'))
      return partes[2] === 'g' ? valor / 1000 : valor
    },
    lesson: '',
  },
]

const TESTS: Array<{ input: string; expected: number | null }> = [
  { input: '2,4 kg', expected: 2.4 },
  { input: '2.4', expected: 2.4 },
  { input: '800 g', expected: 0.8 },
  { input: '', expected: null },
  { input: 'tres kilos', expected: null },
]

function runTests(attempt: Attempt): Array<TestResult> {
  return TESTS.map((test) => {
    const actual = attempt.run(test.input)
    return { ...test, actual, passed: actual === test.expected }
  })
}

export function describeValue(value: number | null): string {
  return value === null ? 'null' : String(value)
}

function actorPrompt(lessons: Array<string>): Array<ChatMessage> {
  const memory =
    lessons.length === 0
      ? ''
      : `\n\nLecciones de intentos anteriores (memoria episódica):\n${lessons.map((lesson, index) => `${index + 1}. ${lesson}`).join('\n')}`
  return [
    { role: 'system', content: ACTOR_SYSTEM },
    { role: 'user', content: `${TASK}${memory}` },
  ]
}

function reflectionPrompt(number: number, attempt: Attempt, results: Array<TestResult>): Array<ChatMessage> {
  const passed = results.filter((result) => result.passed).length
  const lines = results.map(
    (result) =>
      `${result.passed ? 'pasa' : 'falla'}: parsearPeso(${JSON.stringify(result.input)}) devuelve ${describeValue(result.actual)}; se esperaba ${describeValue(result.expected)}`,
  )
  return [
    { role: 'system', content: REFLECTION_SYSTEM },
    {
      role: 'user',
      content: `Tarea: ${TASK}\n\nCódigo del intento ${number}:\n${attempt.code}\n\nTests del Evaluator: pasan ${passed} de ${results.length}.\n${lines.join('\n')}`,
    },
  ]
}

export function buildReflexion(keepMemory: boolean): Array<ReflectionEvent> {
  const events: Array<ReflectionEvent> = []
  const lessons: Array<string> = []
  for (let number = 1; number <= MAX_ATTEMPTS; number += 1) {
    // The scripted Actor only changes its code when a lesson tells it what went wrong.
    const attempt = attempts[Math.min(lessons.length, attempts.length - 1)]
    if (!attempt) {
      break
    }
    const results = runTests(attempt)
    events.push(
      { kind: 'request', who: `Actor, intento ${number}`, messages: actorPrompt(lessons), tools: [] },
      {
        kind: 'reply',
        who: `Actor, intento ${number}`,
        message: { role: 'assistant', content: attempt.code },
        format: 'code',
      },
      { kind: 'tests', attempt: number, results },
    )
    if (results.every((result) => result.passed)) {
      events.push({
        kind: 'end',
        tone: 'ok',
        text: `El Evaluator da por buena la función en el intento ${number} y el bucle se para.`,
      })
      return events
    }
    if (number === MAX_ATTEMPTS) {
      break
    }
    if (!keepMemory) {
      events.push({
        kind: 'note',
        text: 'No hay memoria episódica: el siguiente intento recibe exactamente el mismo prompt que este.',
      })
      continue
    }
    lessons.push(attempt.lesson)
    events.push(
      { kind: 'request', who: 'Self-Reflection', messages: reflectionPrompt(number, attempt, results), tools: [] },
      {
        kind: 'reply',
        who: 'Self-Reflection',
        message: { role: 'assistant', content: attempt.lesson },
        format: 'text',
      },
      { kind: 'memory', lesson: attempt.lesson, count: lessons.length },
    )
  }
  events.push({
    kind: 'end',
    tone: 'fail',
    text: keepMemory
      ? `Se agotan los ${MAX_ATTEMPTS} intentos sin pasar los tests.`
      : `Se agotan los ${MAX_ATTEMPTS} intentos sin pasar los tests. Sin lecciones, cada intento parte de cero y repite el mismo error.`,
  })
  return events
}

// Self-Refine and CRITIC start from the same flawed draft in the shipping conversation.

const SHOP_SYSTEM =
  'Eres el asistente de envíos de una tienda online. Usa las herramientas para consultar datos reales; no inventes precios ni plazos. Responde en español y con brevedad.'

export const shippingTools: Array<ToolSchema> = [
  {
    type: 'function',
    function: {
      name: 'buscar_ultimo_pedido',
      description:
        'Devuelve el pedido más reciente de un cliente: id, peso en kg, almacén de origen y estado. Úsala antes de cotizar un envío si no conoces el pedido.',
      parameters: {
        type: 'object',
        properties: {
          cliente_id: { type: 'string', description: 'Identificador del cliente, por ejemplo "C-1042".' },
        },
        required: ['cliente_id'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'cotizar_envio',
      description:
        'Calcula el precio en euros y el plazo en días laborables de un envío entre dos ciudades españolas. peso_kg es un número en kilogramos, por ejemplo 2.4.',
      parameters: {
        type: 'object',
        properties: {
          origen: { type: 'string', description: 'Ciudad del almacén de origen.' },
          destino: { type: 'string', description: 'Ciudad de destino.' },
          peso_kg: { type: 'number', description: 'Peso del paquete en kilogramos.' },
        },
        required: ['origen', 'destino', 'peso_kg'],
        additionalProperties: false,
      },
    },
  },
]

function toolCall(id: string, name: string, args: JsonObject, content: string | null): AssistantMessage {
  return {
    role: 'assistant',
    content,
    tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }],
  }
}

const conversation: Array<ChatMessage> = [
  { role: 'system', content: SHOP_SYSTEM },
  { role: 'user', content: '¿Cuánto me costaría enviar mi último pedido a Valencia? Mi número de cliente es C-1042.' },
  toolCall('call_1', 'buscar_ultimo_pedido', { cliente_id: 'C-1042' }, 'Primero busco tu último pedido.'),
  {
    role: 'tool',
    tool_call_id: 'call_1',
    content: JSON.stringify({ pedido_id: 'P-88213', peso_kg: 2.4, almacen: 'Zaragoza', estado: 'pendiente de envío' }),
  },
  toolCall(
    'call_2',
    'cotizar_envio',
    { origen: 'Zaragoza', destino: 'Valencia', peso_kg: 2.4 },
    'Ahora calculo el envío desde el almacén.',
  ),
  {
    role: 'tool',
    tool_call_id: 'call_2',
    content: JSON.stringify({ peso_facturado_kg: '2.4', precio_eur: 6.9, plazo_dias: 2 }),
  },
  {
    role: 'assistant',
    content:
      'Tu último pedido (P-88213, 2,4 kg) sale del almacén de Zaragoza. Enviarlo a Valencia cuesta 6,90 € y tarda 2 días laborables.',
  },
  { role: 'user', content: '¿Y si lo envío a Bilbao?' },
]

/** The draft answers from what is already in context instead of quoting Bilbao: the Valencia figures leak in. */
const DRAFT: AssistantMessage = {
  role: 'assistant',
  content: 'A Bilbao te costaría 6,90 € y tardaría 2 días laborables.',
}

const FEEDBACK_REQUEST =
  'Revisa tu respuesta anterior: ¿es clara y responde a lo que pregunta el cliente? Da instrucciones concretas para mejorarla, o responde solo STOP si no hay nada que mejorar.'

const REFINE_REQUEST = 'Reescribe tu respuesta aplicando esas instrucciones. Escribe solo la respuesta para el cliente.'

const CRITIC_REQUEST =
  'Antes de enviar tu respuesta, comprueba cada dato con las herramientas. Si alguno no coincide, corrígelo y escribe la respuesta final.'

function draftEvents(): Array<ReflectionEvent> {
  return [
    { kind: 'request', who: 'modelo, borrador', messages: conversation, tools: shippingTools },
    { kind: 'reply', who: 'borrador', message: DRAFT, format: 'text' },
  ]
}

export function buildSelfRefine(): Array<ReflectionEvent> {
  const feedback1: AssistantMessage = {
    role: 'assistant',
    content:
      'Responde a la pregunta, pero es seca. Repite el número de pedido para que el cliente sepa de qué envío hablas y ofrécele tramitarlo.',
  }
  const refined: AssistantMessage = {
    role: 'assistant',
    content:
      'Enviar tu pedido P-88213 a Bilbao te costaría 6,90 € y tardaría 2 días laborables. Si quieres, lo tramito ahora.',
  }
  const firstReview: Array<ChatMessage> = [...conversation, DRAFT, { role: 'user', content: FEEDBACK_REQUEST }]
  const refine: Array<ChatMessage> = [...firstReview, feedback1, { role: 'user', content: REFINE_REQUEST }]
  const secondReview: Array<ChatMessage> = [...conversation, refined, { role: 'user', content: FEEDBACK_REQUEST }]
  return [
    ...draftEvents(),
    { kind: 'request', who: 'modelo, crítica 1', messages: firstReview, tools: [] },
    { kind: 'reply', who: 'crítica 1', message: feedback1, format: 'text' },
    { kind: 'request', who: 'modelo, reescritura', messages: refine, tools: [] },
    { kind: 'reply', who: 'reescritura', message: refined, format: 'text' },
    { kind: 'request', who: 'modelo, crítica 2', messages: secondReview, tools: [] },
    { kind: 'reply', who: 'crítica 2', message: { role: 'assistant', content: 'STOP' }, format: 'text' },
    {
      kind: 'end',
      tone: 'warn',
      text: 'Self-Refine se para cuando la crítica dice STOP. El texto ha mejorado, pero el precio y el plazo siguen siendo los de Valencia, porque nada de fuera del modelo los ha comprobado.',
    },
  ]
}

export function buildCritic(): Array<ReflectionEvent> {
  const check = toolCall(
    'call_3',
    'cotizar_envio',
    { origen: 'Zaragoza', destino: 'Bilbao', peso_kg: 2.4 },
    'Compruebo el precio y el plazo a Bilbao con la herramienta de tarifas.',
  )
  const observation: ToolMessage = {
    role: 'tool',
    tool_call_id: 'call_3',
    content: JSON.stringify({ peso_facturado_kg: '2.4', precio_eur: 7.4, plazo_dias: 3 }),
  }
  const corrected: AssistantMessage = {
    role: 'assistant',
    content:
      'El borrador decía 6,90 € y 2 días, que son los datos de Valencia. Respuesta corregida: a Bilbao te costaría 7,40 € y tardaría 3 días laborables.',
  }
  const verify: Array<ChatMessage> = [...conversation, DRAFT, { role: 'user', content: CRITIC_REQUEST }]
  return [
    ...draftEvents(),
    { kind: 'request', who: 'modelo, verificación', messages: verify, tools: shippingTools },
    { kind: 'reply', who: 'verificación', message: check, format: 'text' },
    { kind: 'tool', message: observation },
    { kind: 'request', who: 'modelo, corrección', messages: [...verify, check, observation], tools: shippingTools },
    { kind: 'reply', who: 'corrección', message: corrected, format: 'text' },
    {
      kind: 'end',
      tone: 'ok',
      text: 'CRITIC corrige el dato porque lo contrasta con la herramienta de tarifas, que está fuera del modelo.',
    },
  ]
}

export function buildReflectionRun(method: ReflectionMethod, keepMemory: boolean): Array<ReflectionEvent> {
  switch (method) {
    case 'reflexion':
      return buildReflexion(keepMemory)
    case 'self-refine':
      return buildSelfRefine()
    case 'critic':
      return buildCritic()
  }
}
