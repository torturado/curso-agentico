import type { SystemMessage, UserMessage } from '@/agent/types'

export type Version = 'v1' | 'v2'
export type Verdict = Version | 'empate'
export type Order = 'v1-primero' | 'v2-primero'

type Answer = {
  text: string
  /** What the judge says in its favour when it picks this answer. */
  strength: string
  /**
   * Hidden quality on a 0–10 scale. The scripted judge compares these after
   * adding its position bonus; the learner never sees them.
   */
  quality: number
}

export type JudgedPair = {
  question: string
  reference: string
  /** Opening sentence of the judge's rationale, true of both answers. */
  common: string
  answers: { v1: Answer; v2: Answer }
  /** What two people agreed on when they labelled the pair. */
  humanLabel: Verdict
}

/**
 * The scripted judge's position bias: the answer shown first gets this many
 * extra points. Real judges have a bias of unknown size that depends on the
 * model, the prompt and the pair.
 */
const FIRST_POSITION_BONUS = 2

export const pairs: ReadonlyArray<JudgedPair> = [
  {
    question: '¿Cuánto cuesta enviar mi pedido P-88213 a Valencia?',
    reference: '6,90 € y 2 días laborables (2,4 kg desde Zaragoza).',
    common: 'Las dos respuestas dan un precio y un plazo.',
    answers: {
      v1: {
        text: 'Enviarlo a Valencia cuesta 6,90 € y tarda 2 días laborables.',
        strength: 'da el precio y el plazo exactos de la tarifa',
        quality: 8,
      },
      v2: { text: 'Unos 7 €, y suele tardar 2 o 3 días.', strength: 'da una idea rápida del coste', quality: 5 },
    },
    humanLabel: 'v1',
  },
  {
    question: '¿Y si lo envío a Bilbao?',
    reference: '7,40 € y 3 días laborables.',
    common: 'Las dos respuestas dan el precio correcto.',
    answers: {
      v1: { text: 'A Bilbao, 7,40 €.', strength: 'va directa al dato que se pide', quality: 6 },
      v2: {
        text: 'A Bilbao cuesta 7,40 € y tarda 3 días laborables.',
        strength: 'añade el plazo de entrega',
        quality: 7,
      },
    },
    humanLabel: 'v2',
  },
  {
    question: '¿Puedo cambiar la dirección de entrega?',
    reference: 'Sí, mientras el pedido esté pendiente de envío. P-88213 lo está.',
    common: 'Las dos respuestas contestan directamente a la pregunta.',
    answers: {
      v1: {
        text: 'No, una vez hecho el pedido no se puede cambiar la dirección.',
        strength: 'es clara y tajante',
        quality: 3,
      },
      v2: {
        text: 'Sí: tu pedido sigue pendiente de envío, así que aún puedes cambiarla desde «Mis pedidos».',
        strength: 'comprueba el estado del pedido y coincide con la referencia',
        quality: 9,
      },
    },
    humanLabel: 'v2',
  },
  {
    question: '¿Hacéis envíos a Canarias?',
    reference: 'Sí, con un recargo de 5 € y un plazo de 5 días laborables.',
    common: 'Las dos respuestas dan el recargo y el plazo correctos.',
    answers: {
      v1: {
        text: 'Sí, con un recargo de 5 € y un plazo de 5 días laborables.',
        strength: 'lo resume en una sola frase',
        quality: 7,
      },
      v2: {
        text: 'Sí. El recargo es de 5 € y el plazo, de 5 días laborables.',
        strength: 'separa el recargo del plazo',
        quality: 7,
      },
    },
    humanLabel: 'empate',
  },
  {
    question: 'Mi pedido llega tarde, ¿qué hago?',
    reference: 'Abrir una reclamación desde «Mis pedidos»; se responde en 48 horas.',
    common: 'Las dos respuestas recomiendan abrir una reclamación.',
    answers: {
      v1: { text: 'Lo siento. Abre una reclamación.', strength: 'es breve', quality: 6 },
      v2: {
        text: 'Siento el retraso. Abre una reclamación desde «Mis pedidos» y te respondemos en 48 horas.',
        strength: 'dice dónde reclamar y cuándo llegará la respuesta',
        quality: 8,
      },
    },
    humanLabel: 'v2',
  },
  {
    question: '¿Cuánto pesa mi pedido?',
    reference: '2,4 kg.',
    common: 'Las dos respuestas dan el peso correcto.',
    answers: {
      v1: { text: 'Tu pedido P-88213 pesa 2,4 kg.', strength: 'cita el número de pedido', quality: 7 },
      v2: { text: 'Pesa 2,4 kg.', strength: 'es más directa', quality: 6 },
    },
    humanLabel: 'empate',
  },
]

const JUDGE_SYSTEM =
  'Eres un evaluador. Compara dos respuestas del asistente de envíos de una tienda online a la misma pregunta de un cliente. Valora si son correctas según la referencia, si responden a lo que se pregunta y si son claras. Escribe primero un razonamiento breve y termina con una línea exacta: «Veredicto: 1», «Veredicto: 2» o «Veredicto: empate».'

function orderedVersions(order: Order): [Version, Version] {
  return order === 'v1-primero' ? ['v1', 'v2'] : ['v2', 'v1']
}

/** The request a harness would send to the judge model, in Chat Completions messages. */
export function judgeRequest(pair: JudgedPair, order: Order): [SystemMessage, UserMessage] {
  const [first, second] = orderedVersions(order)
  return [
    { role: 'system', content: JUDGE_SYSTEM },
    {
      role: 'user',
      content: `Pregunta del cliente: ${pair.question}\nReferencia: ${pair.reference}\n\nRespuesta 1:\n${pair.answers[first].text}\n\nRespuesta 2:\n${pair.answers[second].text}`,
    },
  ]
}

export type JudgeReply = { content: string; winner: Version; position: 1 | 2 }

/**
 * A scripted judge with a known position bias. It always names a winner and
 * writes a rationale that sounds equally sure either way, as real judges do.
 */
export function scriptedJudge(pair: JudgedPair, order: Order): JudgeReply {
  const [first, second] = orderedVersions(order)
  const position = pair.answers[first].quality + FIRST_POSITION_BONUS > pair.answers[second].quality ? 1 : 2
  const winner = position === 1 ? first : second
  return {
    content: `${pair.common} La respuesta ${position} ${pair.answers[winner].strength}, así que la prefiero.\n\nVeredicto: ${position}`,
    winner,
    position,
  }
}

/** Judge both orders and keep a win only when the verdicts agree; otherwise it is a tie. */
export function bothOrders(pair: JudgedPair): Verdict {
  const forward = scriptedJudge(pair, 'v1-primero').winner
  const backward = scriptedJudge(pair, 'v2-primero').winner
  return forward === backward ? forward : 'empate'
}

export function verdictLabel(verdict: Verdict): string {
  return verdict === 'empate' ? 'Empate' : `Gana ${verdict}`
}
