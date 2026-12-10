/// <reference lib="webworker" />
import { exerciseDefinitions } from '@/exercises/definitions'
import type { RunMessage, RunRequest } from './protocol'

declare const self: DedicatedWorkerGlobalScope

/** Whatever the learner defined under the exercise's entry name; the tests check how it behaves. */
type LearnerFunction = (...args: Array<never>) => void

function post(message: RunMessage) {
  self.postMessage(message)
}

function describe(error: unknown): string {
  if (error instanceof Error) {
    return error.name === 'ExpectationError' ? error.message : `${error.name}: ${error.message}`
  }
  return String(error)
}

self.addEventListener('message', (event: MessageEvent<RunRequest>) => {
  void (async () => {
    const definition = exerciseDefinitions[event.data.exerciseId]
    if (!definition) {
      post({ type: 'load-error', message: `No existe el ejercicio ${event.data.exerciseId}.` })
      return
    }
    const { code } = event.data
    const { entry } = definition
    let subject: LearnerFunction | undefined
    try {
      // Evaluating the learner's own code in this isolated worker is the purpose of the runner,
      // and this is the only place it happens.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      const factory = new Function(
        `"use strict";\n${code}\n;return typeof ${entry} === "function" ? ${entry} : undefined;`,
      ) as () => LearnerFunction | undefined
      subject = factory()
    } catch (error) {
      post({ type: 'load-error', message: `Tu código no se puede cargar: ${describe(error)}` })
      return
    }
    if (typeof subject !== 'function') {
      post({ type: 'load-error', message: `Define una función llamada ${definition.entry}.` })
      return
    }
    for (const [index, test] of definition.tests.entries()) {
      try {
        await test.run(subject)
        post({ type: 'test', index, name: test.name, ok: true })
      } catch (error) {
        post({ type: 'test', index, name: test.name, ok: false, message: describe(error) })
      }
    }
    post({ type: 'done' })
  })()
})
