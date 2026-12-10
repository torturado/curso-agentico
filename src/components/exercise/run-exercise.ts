import type { RunMessage, RunOutcome, RunRequest, TestResult } from './protocol'

/**
 * Runs the learner's code in a fresh worker. A fresh worker per run means no
 * state leaks between runs, and terminating it is the only reliable way to stop
 * an infinite loop.
 */
export function runExercise(request: RunRequest, testNames: Array<string>, timeoutMs: number): Promise<RunOutcome> {
  return new Promise((resolve) => {
    const worker = new Worker(new URL('./runner.worker.ts', import.meta.url), { type: 'module' })
    const results: Array<TestResult> = testNames.map((name) => ({ status: 'not-finished', name }))
    let settled = false

    const finish = (outcome: RunOutcome) => {
      if (settled) {
        return
      }
      settled = true
      window.clearTimeout(timer)
      worker.terminate()
      resolve(outcome)
    }

    const timer = window.setTimeout(() => finish({ kind: 'timeout', results, timeoutMs }), timeoutMs)

    worker.addEventListener('message', (event: MessageEvent<RunMessage>) => {
      const message = event.data
      if (message.type === 'load-error') {
        finish({ kind: 'load-error', message: message.message })
      } else if (message.type === 'test') {
        results[message.index] = message.ok
          ? { status: 'passed', name: message.name }
          : { status: 'failed', name: message.name, message: message.message ?? 'Falló sin mensaje.' }
      } else {
        finish({ kind: 'finished', results })
      }
    })
    worker.addEventListener('error', (event) => {
      event.preventDefault()
      finish({ kind: 'load-error', message: `El código falló al cargarse: ${event.message}` })
    })
    worker.postMessage(request)
  })
}
