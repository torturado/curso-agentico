export type RunRequest = { exerciseId: string; code: string }

export type RunMessage =
  | { type: 'load-error'; message: string }
  | { type: 'test'; index: number; name: string; ok: boolean; message?: string }
  | { type: 'done' }

export type TestResult =
  | { status: 'passed'; name: string }
  | { status: 'failed'; name: string; message: string }
  | { status: 'not-finished'; name: string }

export type RunOutcome =
  | { kind: 'load-error'; message: string }
  | { kind: 'finished'; results: Array<TestResult> }
  | { kind: 'timeout'; results: Array<TestResult>; timeoutMs: number }
