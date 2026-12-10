import type { LoadedExercise } from './define'

/**
 * Test suites by exercise id. Each exercise lives in its own folder, named by
 * its id, with a tests.ts whose default export is a defineExercise() result.
 * Imported only by the runner worker.
 */
const modules = import.meta.glob<{ default: LoadedExercise }>('./*/tests.ts', { eager: true })

export const exerciseDefinitions: Record<string, LoadedExercise> = Object.fromEntries(
  Object.entries(modules).map(([path, module]) => [path.split('/')[1] ?? path, module.default]),
)
