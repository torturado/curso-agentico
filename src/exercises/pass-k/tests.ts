import { defineExercise, expect } from '../define'

type PassK = (n: number, c: number, k: number) => { passAtK: number; passHatK: number }

/*
 * Every expected value below was computed independently with Python's exact
 * integer binomials, using the command in the comment next to it, e.g.
 *   python3 -c "from math import comb; from fractions import Fraction as F; print(float(1 - F(comb(15, 2), comb(100, 2))))"
 * Floats are compared with a tolerance, never with ===.
 */

function close(actual: unknown, expected: number, label: string): void {
  expect(
    typeof actual === 'number' && Number.isFinite(actual),
    `${label} debe ser un número finito, y es ${String(actual)}. Si sale NaN o Infinity, algún factorial se ha desbordado.`,
  )
  const tolerance = 1e-12 + 1e-9 * Math.abs(expected)
  expect(Math.abs(actual - expected) <= tolerance, `${label} debe valer ${expected}, y vale ${actual}.`)
}

function check(passK: PassK, n: number, c: number, k: number, passAt: number, passHat: number): void {
  const result = passK(n, c, k)
  expect(typeof result === 'object' && result !== null, 'passK debe devolver un objeto { passAtK, passHatK }.')
  close(result.passAtK, passAt, `pass@${k} con n = ${n}, c = ${c}`)
  close(result.passHatK, passHat, `pass^${k} con n = ${n}, c = ${c}`)
}

function caught(run: () => void) {
  try {
    run()
  } catch (error) {
    return { error }
  }
  return null
}

function expectRangeError(passK: PassK, n: number, c: number, k: number, why: string): void {
  const outcome = caught(() => passK(n, c, k))
  expect(
    outcome !== null && outcome.error instanceof RangeError,
    `passK(${n}, ${c}, ${k}) debe lanzar un RangeError porque ${why}. ${
      outcome === null ? 'No ha lanzado nada.' : `Ha lanzado ${String(outcome.error)}.`
    }`,
  )
}

export default defineExercise<PassK>({
  entry: 'passK',
  timeoutMs: 3000,
  tests: [
    {
      name: 'Con k = 1, pass@1 y pass^1 valen c / n',
      run: (passK) => {
        // python3 -c "from math import comb; from fractions import Fraction as F; print(float(1 - F(comb(7, 1), comb(10, 1))), comb(3, 1) / comb(10, 1))"  → 0.3 0.3
        check(passK, 10, 3, 1, 0.3, 0.3)
        // python3 -c "from math import comb; from fractions import Fraction as F; print(float(1 - F(comb(10, 1), comb(20, 1))), comb(10, 1) / comb(20, 1))"  → 0.5 0.5
        check(passK, 20, 10, 1, 0.5, 0.5)
      },
    },
    {
      name: 'Con c = 85 de 100 y k = 2, pass@2 sube y pass^2 baja',
      run: (passK) => {
        // python3 -c "from math import comb; from fractions import Fraction as F; print(float(1 - F(comb(15, 2), comb(100, 2))))"  → 0.9787878787878788
        // python3 -c "from math import comb; print(comb(85, 2) / comb(100, 2))"      → 0.7212121212121212
        check(passK, 100, 85, 2, 0.9787878787878788, 0.7212121212121212)
      },
    },
    {
      name: 'Con c = 45 de 100 y k = 3, pass@3 sube y pass^3 se hunde',
      run: (passK) => {
        // python3 -c "from math import comb; from fractions import Fraction as F; print(float(1 - F(comb(55, 3), comb(100, 3))))"  → 0.8377551020408164
        // python3 -c "from math import comb; print(comb(45, 3) / comb(100, 3))"      → 0.08775510204081632
        check(passK, 100, 45, 3, 0.8377551020408164, 0.08775510204081632)
      },
    },
    {
      name: 'n = 200 y k = 50 no desbordan: c = 4',
      run: (passK) => {
        // python3 -c "from math import comb; from fractions import Fraction as F; print(float(1 - F(comb(196, 50), comb(200, 50))))"  → 0.6867853341465054
        // pass^50 is 0 because c = 4 < k = 50.
        check(passK, 200, 4, 50, 0.6867853341465054, 0)
      },
    },
    {
      name: 'n = 200 y k = 50 no desbordan: c = 196',
      run: (passK) => {
        // pass@50 is 1 because n − c = 4 < k = 50.
        // python3 -c "from math import comb; print(comb(196, 50) / comb(200, 50))"  → 0.3132146658534945
        check(passK, 200, 196, 50, 1, 0.3132146658534945)
      },
    },
    {
      name: 'c = 0: ningún ensayo salió bien',
      run: (passK) => {
        // python3 -c "from math import comb; from fractions import Fraction as F; print(float(1 - F(comb(10, 3), comb(10, 3))))"  → 0.0 ; pass^3 is 0 because c < k.
        check(passK, 10, 0, 3, 0, 0)
      },
    },
    {
      name: 'c = n: todos los ensayos salieron bien',
      run: (passK) => {
        // python3 -c "from math import comb; print(comb(10, 3) / comb(10, 3))"  → 1.0 ; pass@3 is 1 because n − c = 0 < k.
        check(passK, 10, 10, 3, 1, 1)
      },
    },
    {
      name: 'Si n − c < k, pass@k es exactamente 1',
      run: (passK) => {
        // Any k draws must include a success when fewer than k trials failed.
        // python3 -c "from math import comb; print(comb(8, 3) / comb(10, 3))"  → 0.4666666666666667
        check(passK, 10, 8, 3, 1, 0.4666666666666667)
        // n = 2, c = 1, k = 2: the pass@2 = 1 that the lesson warns about when n is not much larger than k.
        // python3 -c "from math import comb; print(comb(1, 2) / comb(2, 2))"  → 0.0
        check(passK, 2, 1, 2, 1, 0)
      },
    },
    {
      name: 'Si c < k, pass^k es exactamente 0',
      run: (passK) => {
        // python3 -c "from math import comb; from fractions import Fraction as F; print(float(1 - F(comb(8, 3), comb(10, 3))))"  → 0.5333333333333333
        check(passK, 10, 2, 3, 0.5333333333333333, 0)
      },
    },
    {
      name: 'Las entradas imposibles lanzan RangeError',
      run: (passK) => {
        expectRangeError(passK, 10, 2.5, 3, 'c no es un entero')
        expectRangeError(passK, 10.5, 2, 3, 'n no es un entero')
        expectRangeError(passK, 10, 2, 0, 'k debe ser al menos 1')
        expectRangeError(passK, 10, 2, 11, 'k no puede ser mayor que n')
        expectRangeError(passK, 10, 11, 3, 'c no puede ser mayor que n')
        expectRangeError(passK, 10, -1, 3, 'c no puede ser negativo')
        expectRangeError(passK, -5, 0, 1, 'n no puede ser negativo')
      },
    },
  ],
})
