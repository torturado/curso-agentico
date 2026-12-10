import { javascript } from '@codemirror/lang-javascript'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import CodeMirror from '@uiw/react-codemirror'
import { CircleCheck, CircleDashed, CircleX, Play, RotateCcw } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { useProgress } from '@/course/progress'
import { exerciseDefinitions } from '@/exercises/definitions'
import { exerciseSource } from '@/exercises/sources'
import { cn } from '@/lib/utils'
import type { RunOutcome } from './protocol'
import { runExercise } from './run-exercise'

const editorTheme = EditorView.theme({
  '&': {
    fontSize: '0.8125rem',
    backgroundColor: 'var(--surface)',
    color: 'var(--ink)',
  },
  '.cm-content': { fontFamily: 'var(--font-mono)', caretColor: 'var(--ink)' },
  '.cm-gutters': {
    backgroundColor: 'var(--surface-sunken)',
    color: 'var(--ink-muted)',
    borderRight: '1px solid var(--rule)',
  },
  '.cm-activeLine': { backgroundColor: 'color-mix(in oklab, var(--surface-sunken) 60%, transparent)' },
  '.cm-activeLineGutter': { backgroundColor: 'var(--surface-sunken)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
    backgroundColor: 'color-mix(in oklab, var(--wire-system) 22%, transparent) !important',
  },
})

// CodeMirror's default highlight style is tuned for a white background only.
// These colours match the lesson's code blocks and follow the light or dark theme.
const highlightStyle = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword, tags.controlKeyword, tags.moduleKeyword], color: 'var(--code-keyword)' },
  { tag: [tags.string, tags.special(tags.string), tags.regexp], color: 'var(--code-string)' },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], color: 'var(--code-constant)' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: 'var(--code-comment)', fontStyle: 'italic' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: 'var(--code-function)' },
  { tag: tags.invalid, color: 'var(--fail)' },
])

const extensions = [javascript(), EditorView.lineWrapping, editorTheme, syntaxHighlighting(highlightStyle)]

type ExerciseProps = {
  /** Folder name under src/exercises. */
  id: string
  title: string
  children: ReactNode
}

function Summary({ outcome }: { outcome: RunOutcome }) {
  if (outcome.kind === 'load-error') {
    return <p className="text-ui text-fail">{outcome.message}</p>
  }
  const passed = outcome.results.filter((result) => result.status === 'passed').length
  const total = outcome.results.length
  if (outcome.kind === 'timeout') {
    return (
      <p className="text-ui text-fail">
        Tu código no terminó en {outcome.timeoutMs / 1000} s y se ha detenido. Si un test se queda sin terminar, busca
        un bucle sin salida. Pasan {passed} de {total} tests.
      </p>
    )
  }
  return (
    <p className={cn('text-ui', passed === total ? 'text-ok' : 'text-ink')}>
      {passed === total ? `Pasan los ${total} tests.` : `Pasan ${passed} de ${total} tests.`}
    </p>
  )
}

/**
 * An editable exercise. The learner's code runs in a Web Worker against the
 * tests in src/exercises/<id>/tests.ts, with a time limit.
 */
export function Exercise({ id, title, children }: ExerciseProps) {
  const definition = exerciseDefinitions[id]
  const source = exerciseSource(id)
  if (!definition || !source) {
    throw new Error(`Falta el ejercicio "${id}" en src/exercises.`)
  }

  const savedCode = useProgress((state) => state.exercises[id]?.code)
  const passedBefore = useProgress((state) => state.exercises[id]?.passed === true)
  const saveExerciseCode = useProgress((state) => state.saveExerciseCode)
  const markExercise = useProgress((state) => state.markExercise)
  const [outcome, setOutcome] = useState<RunOutcome | null>(null)
  const [ranCode, setRanCode] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [showSolution, setShowSolution] = useState(false)
  const headingId = useId()
  const code = savedCode || source.starter
  const testNames = useMemo(() => definition.tests.map((test) => test.name), [definition])
  const results = outcome && outcome.kind !== 'load-error' ? outcome.results : null

  const run = async () => {
    setRunning(true)
    const submitted = code
    const result = await runExercise({ exerciseId: id, code: submitted }, testNames, definition.timeoutMs)
    setOutcome(result)
    setRanCode(submitted)
    setRunning(false)
    markExercise(id, result.kind === 'finished' && result.results.every((test) => test.status === 'passed'))
  }

  return (
    <section aria-labelledby={headingId} className="lesson-wide my-10 rounded-lg border border-rule-strong bg-surface">
      <header className="border-b border-rule px-4 py-3 sm:px-5">
        <h3 id={headingId} className="type-heading text-h3">
          {title}
        </h3>
        {passedBefore ? <p className="mt-0.5 text-sm text-ok">Ya lo resolviste.</p> : null}
      </header>
      <div className="prose-lesson px-4 py-4 sm:px-5">{children}</div>
      <div className="border-y border-rule">
        <CodeMirror
          value={code}
          onChange={(value) => saveExerciseCode(id, value)}
          extensions={extensions}
          theme="none"
          basicSetup={{ foldGutter: false, highlightActiveLine: true, autocompletion: false }}
          aria-label={`Editor de código: ${title}`}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2 px-4 py-3 sm:px-5">
        <Button onClick={() => void run()} disabled={running}>
          <Play data-icon="inline-start" />
          {running ? 'Ejecutando tests…' : 'Ejecutar tests'}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            saveExerciseCode(id, source.starter)
            setOutcome(null)
          }}
          disabled={running}
        >
          <RotateCcw data-icon="inline-start" />
          Restaurar el código inicial
        </Button>
        <Button
          variant="ghost"
          onClick={() => setShowSolution((value) => !value)}
          disabled={outcome === null && !passedBefore}
        >
          {showSolution ? 'Ocultar la solución' : 'Ver una solución'}
        </Button>
        {outcome === null && !passedBefore ? (
          <span className="text-sm text-ink-muted">La solución se desbloquea al ejecutar los tests una vez.</span>
        ) : null}
      </div>
      <div aria-live="polite" className="px-4 pb-4 sm:px-5">
        {outcome ? <Summary outcome={outcome} /> : null}
        {outcome && ranCode !== code ? (
          <p className="mt-1 text-sm text-ink-muted">Has cambiado el código desde la última ejecución.</p>
        ) : null}
        {results ? (
          <ol className="mt-3 flex flex-col gap-2">
            {results.map((result) => (
              <li key={result.name} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2 text-ui">
                {result.status === 'passed' ? (
                  <CircleCheck aria-label="Pasa" className="mt-0.5 size-4 text-ok" />
                ) : result.status === 'failed' ? (
                  <CircleX aria-label="Falla" className="mt-0.5 size-4 text-fail" />
                ) : (
                  <CircleDashed aria-label="Sin terminar" className="mt-0.5 size-4 text-ink-muted" />
                )}
                <div className="min-w-0">
                  <p className={cn(result.status === 'not-finished' && 'text-ink-muted')}>{result.name}</p>
                  {result.status === 'failed' ? (
                    <pre className="mt-1 font-mono text-code whitespace-pre-wrap text-ink-muted">{result.message}</pre>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        ) : null}
        {showSolution ? (
          <div className="mt-4">
            <p className="text-sm text-ink-muted">
              Una solución posible. Compárala con la tuya antes de copiarla: lo que importa es por qué cada guarda está
              ahí.
            </p>
            <div className="mt-2 overflow-hidden rounded-md border border-rule">
              <CodeMirror
                value={source.solution}
                editable={false}
                extensions={extensions}
                theme="none"
                basicSetup={{ foldGutter: false }}
              />
            </div>
          </div>
        ) : null}
      </div>
    </section>
  )
}
