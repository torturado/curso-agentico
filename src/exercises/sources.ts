/**
 * Starter and reference code shown in the editor, by exercise id (the folder
 * name). Every exercise folder has starter.js and solution.js.
 */
const starters = import.meta.glob<string>('./*/starter.js', { query: '?raw', import: 'default', eager: true })
const solutions = import.meta.glob<string>('./*/solution.js', { query: '?raw', import: 'default', eager: true })

function byId(files: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(files).map(([path, source]) => [path.split('/')[1] ?? path, source]))
}

const starterById = byId(starters)
const solutionById = byId(solutions)

export function exerciseSource(id: string): { starter: string; solution: string } | undefined {
  const starter = starterById[id]
  const solution = solutionById[id]
  return starter === undefined || solution === undefined ? undefined : { starter, solution }
}
