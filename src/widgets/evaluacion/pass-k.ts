/**
 * Unbiased estimators from n trials with c successes, in product form so they
 * stay finite for large n (factorials overflow to Infinity at n = 171).
 *
 * pass@k = 1 − C(n − c, k) / C(n, k)   (Chen et al., 2021)
 * pass^k = C(c, k) / C(n, k)           (Yao et al., 2024)
 */
function passAtK(n: number, c: number, k: number): number {
  if (n - c < k) {
    return 1
  }
  let allFail = 1
  for (let i = n - c + 1; i <= n; i += 1) {
    allFail *= 1 - k / i
  }
  return 1 - allFail
}

function passHatK(n: number, c: number, k: number): number {
  if (c < k) {
    return 0
  }
  let allPass = 1
  for (let i = 0; i < k; i += 1) {
    allPass *= (c - i) / (n - i)
  }
  return allPass
}

export type TaskRecord = {
  name: string
  /** One entry per trial, in the order they ran. */
  trials: ReadonlyArray<boolean>
}

export type AgentRecord = {
  id: 'A' | 'B'
  description: string
  tasks: ReadonlyArray<TaskRecord>
}

export const TRIALS = 10

/** Builds a trial row from the trial numbers (1-based) that succeeded. */
function trialsFrom(successes: ReadonlyArray<number>): ReadonlyArray<boolean> {
  return Array.from({ length: TRIALS }, (_value, index) => successes.includes(index + 1))
}

const taskNames = ['Cotizar envío', 'Estado del pedido', 'Cambiar dirección', 'Dos bultos', 'Devolución', 'Reclamación']

/**
 * Two agents with 30 successes in 60 trials each, so the same pass@1 (0,5).
 * A spreads its successes over every task; B concentrates them on three.
 */
export const agents: ReadonlyArray<AgentRecord> = [
  {
    id: 'A',
    description: 'Acierta a veces en todas las tareas.',
    tasks: [
      [1, 2, 4, 5, 7, 8, 10],
      [1, 3, 4, 6, 9, 10],
      [2, 3, 5, 8, 9],
      [1, 4, 6, 7, 10],
      [2, 5, 7, 9],
      [3, 6, 8],
    ].map((successes, index) => ({ name: taskNames[index] ?? '', trials: trialsFrom(successes) })),
  },
  {
    id: 'B',
    description: 'Acierta casi siempre en tres tareas y casi nunca en las otras.',
    tasks: [
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      [1, 2, 3, 4, 5, 7, 8, 9, 10],
      [6],
      [],
      [],
    ].map((successes, index) => ({ name: taskNames[index] ?? '', trials: trialsFrom(successes) })),
  },
]

export function successes(task: TaskRecord): number {
  return task.trials.filter(Boolean).length
}

export type Scores = { passAt: number; passHat: number }

export function taskScores(task: TaskRecord, k: number): Scores {
  const c = successes(task)
  return { passAt: passAtK(task.trials.length, c, k), passHat: passHatK(task.trials.length, c, k) }
}

function mean(values: Array<number>): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

/** Per task first, then the mean over tasks: the benchmark score. */
export function agentScores(agent: AgentRecord, k: number): Scores {
  const perTask = agent.tasks.map((task) => taskScores(task, k))
  return {
    passAt: mean(perTask.map((score) => score.passAt)),
    passHat: mean(perTask.map((score) => score.passHat)),
  }
}

export function formatScore(value: number): string {
  return value.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
