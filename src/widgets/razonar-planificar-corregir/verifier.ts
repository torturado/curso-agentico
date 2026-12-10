/**
 * Best-of-N with a pass/fail verifier: N independent candidates, each correct
 * with probability p. The verifier accepts a correct candidate with probability
 * 1 − falseNegative and a wrong one with probability falsePositive. One accepted
 * candidate is returned at random; if none is accepted, nothing is returned.
 */

export type VerifierId = 'ninguno' | 'compila' | 'juez' | 'tests'

export type Verifier = {
  id: VerifierId
  label: string
  detail: string
  /** Share of wrong candidates the verifier accepts. */
  falsePositive: number
  /** Share of correct candidates the verifier rejects. */
  falseNegative: number
}

/**
 * Wrong candidates whose only test failures are exceptions on invalid input
 * (for example `""`). A verifier that skips tests that throw accepts them.
 */
export const CRASH_ONLY_SHARE = 0.3

export const noVerifier: Verifier = {
  id: 'ninguno',
  label: 'Sin verificador',
  detail: 'Devuelve un candidato cualquiera.',
  falsePositive: 1,
  falseNegative: 0,
}

export const verifiers: ReadonlyArray<Verifier> = [
  noVerifier,
  {
    id: 'compila',
    label: 'Compila',
    detail: 'Acepta el código que compila. Casi todo el código incorrecto compila.',
    falsePositive: 0.9,
    falseNegative: 0,
  },
  {
    id: 'juez',
    label: 'Juez LLM',
    detail: 'Otro modelo lee el código y dice si es correcto. Se equivoca en los dos sentidos.',
    falsePositive: 0.2,
    falseNegative: 0.1,
  },
  {
    id: 'tests',
    label: '12 tests',
    detail: 'Ejecuta casos válidos y no válidos. Solo se cuela lo que los tests no cubren.',
    falsePositive: 0.02,
    falseNegative: 0,
  },
]

export type Selection = {
  /** A correct candidate is returned. */
  correct: number
  /** A wrong candidate the verifier accepted is returned. */
  wrong: number
  /** No candidate passes, so nothing is returned. */
  none: number
  /** Of the candidates the verifier accepts, the share that is correct. Does not depend on N. */
  precision: number
  /** At least one of the N candidates is correct, whatever the verifier does. */
  passAtN: number
}

/** The verifier's false-positive rate once exceptions are handled one way or the other. */
export function effectiveFalsePositive(verifier: Verifier, failClosed: boolean): number {
  if (verifier.id !== 'tests' || failClosed) {
    return verifier.falsePositive
  }
  return Math.min(1, verifier.falsePositive + CRASH_ONLY_SHARE)
}

export function selectBestOfN(p: number, candidates: number, falsePositive: number, falseNegative: number): Selection {
  const accepted = p * (1 - falseNegative)
  const acceptedWrong = (1 - p) * falsePositive
  const anyAccepted = accepted + acceptedWrong
  const precision = anyAccepted === 0 ? 0 : accepted / anyAccepted
  const none = (1 - anyAccepted) ** candidates
  return {
    correct: (1 - none) * precision,
    wrong: (1 - none) * (1 - precision),
    none,
    precision,
    passAtN: 1 - (1 - p) ** candidates,
  }
}
