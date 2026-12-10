/**
 * Exercise tests run inside a Web Worker against the learner's function. They
 * must not touch the DOM. Each test throws an Error with a Spanish message that
 * tells the learner what to fix.
 */
export type ExerciseTest<F> = {
  name: string
  run: (subject: F) => void | Promise<void>
}

export type ExerciseDefinition<F> = {
  /** Name of the function the learner must define. */
  entry: string
  /** Total time the whole suite may take before the worker is stopped. */
  timeoutMs: number
  tests: Array<ExerciseTest<F>>
}

/** What the worker runs: the learner's code is only known to be a function. */
export type LoadedExercise = ExerciseDefinition<unknown>

export function defineExercise<F>(definition: ExerciseDefinition<F>): LoadedExercise {
  return {
    ...definition,
    tests: definition.tests.map((test) => ({
      name: test.name,
      // Trust boundary: the worker has checked the learner defined a function named `entry`;
      // the tests themselves report any mismatch in its behaviour.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      run: (subject: unknown) => test.run(subject as F),
    })),
  }
}

export class ExpectationError extends Error {
  override name = 'ExpectationError'
}

export function expect(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new ExpectationError(message)
  }
}

function stable(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    inner && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).toSorted(([a], [b]) => a.localeCompare(b)))
      : inner,
  )
}

/** Structural equality for plain JSON-like data, ignoring key order. */
export function expectEqual(actual: unknown, expected: unknown, message: string): void {
  const actualText = stable(actual)
  const expectedText = stable(expected)
  if (actualText !== expectedText) {
    throw new ExpectationError(`${message}\nEsperado: ${expectedText}\nRecibido: ${actualText ?? 'undefined'}`)
  }
}
