/**
 * Exact probabilities for self-consistency (sample N answers, keep the most
 * frequent one). Samples are independent; each is the right answer with
 * probability `p`, and otherwise one of several wrong answers, split by `wrongShares`.
 */

export type WrongAnswerSpread = {
  id: 'uno' | 'repartidos' | 'dominante'
  label: string
  detail: string
  /** How the error probability (1 − p) is split among distinct wrong answers. Sums to 1. */
  shares: ReadonlyArray<number>
}

export const sameWrongAnswer: WrongAnswerSpread = {
  id: 'uno',
  label: 'Siempre el mismo error',
  detail: 'Cuando falla, el modelo da siempre la misma respuesta incorrecta.',
  shares: [1],
}

export const wrongAnswerSpreads: ReadonlyArray<WrongAnswerSpread> = [
  sameWrongAnswer,
  {
    id: 'repartidos',
    label: 'Errores repartidos',
    detail: 'Cuando falla, da una de cuatro respuestas incorrectas, todas igual de probables.',
    shares: [0.25, 0.25, 0.25, 0.25],
  },
  {
    id: 'dominante',
    label: 'Un error dominante',
    detail:
      'Cuando falla, el 90 % de las veces da la misma respuesta incorrecta y el resto se reparte entre otras tres.',
    shares: [0.9, 0.1 / 3, 0.1 / 3, 0.1 / 3],
  },
]

const MAX_SAMPLES = 64
const logFactorials: Array<number> = [0]
for (let value = 1; value <= MAX_SAMPLES; value += 1) {
  logFactorials.push((logFactorials[value - 1] ?? 0) + Math.log(value))
}

function logFactorial(value: number): number {
  const result = logFactorials[value]
  if (result === undefined) {
    throw new RangeError(`n debe ser como mucho ${MAX_SAMPLES}`)
  }
  return result
}

/**
 * Probability that plurality voting over `samples` answers returns the right one.
 * Every way of splitting the votes among the answers is enumerated, so the value
 * is exact. When the right answer ties for first place with t wrong answers, the
 * tie is broken at random and counts as 1 / (t + 1).
 */
export function voteAccuracy(p: number, wrongShares: ReadonlyArray<number>, samples: number): number {
  const probabilities = [p, ...wrongShares.map((share) => (1 - p) * share)]
  const logProbabilities = probabilities.map((value) => (value > 0 ? Math.log(value) : Number.NEGATIVE_INFINITY))
  const counts = Array.from({ length: probabilities.length }, () => 0)
  let total = 0

  const visit = (index: number, remaining: number) => {
    if (index === counts.length - 1) {
      counts[index] = remaining
      const right = counts[0] ?? 0
      let wrongBest = 0
      let tiedWithRight = 0
      for (let other = 1; other < counts.length; other += 1) {
        const count = counts[other] ?? 0
        wrongBest = Math.max(wrongBest, count)
        if (count === right) {
          tiedWithRight += 1
        }
      }
      if (right < wrongBest) {
        return
      }
      let logProbability = logFactorial(samples)
      for (let answer = 0; answer < counts.length; answer += 1) {
        const count = counts[answer] ?? 0
        if (count > 0) {
          logProbability += count * (logProbabilities[answer] ?? 0) - logFactorial(count)
        }
      }
      const share = right > wrongBest ? 1 : 1 / (tiedWithRight + 1)
      total += share * Math.exp(logProbability)
      return
    }
    for (let count = 0; count <= remaining; count += 1) {
      counts[index] = count
      visit(index + 1, remaining - count)
    }
  }

  visit(0, samples)
  return total
}
