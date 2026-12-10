import { CircleCheck, CircleX, RotateCcw, Scale } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { autonomyLevels, autonomyTasks } from './autonomy-tasks'
import type { AutonomyLevel, AutonomyTask } from './autonomy-tasks'

type Verdict = 'best' | 'alternative' | 'wrong'

function verdictFor(task: AutonomyTask, choice: AutonomyLevel): Verdict {
  if (choice === task.best) {
    return 'best'
  }
  return task.alternative?.level === choice ? 'alternative' : 'wrong'
}

function levelLabel(level: AutonomyLevel): string {
  return autonomyLevels.find((candidate) => candidate.id === level)?.label ?? level
}

function isLevel(value: string): value is AutonomyLevel {
  return autonomyLevels.some((level) => level.id === value)
}

function Feedback({ task, choice }: { task: AutonomyTask; choice: AutonomyLevel }) {
  const verdict = verdictFor(task, choice)
  const best = `La respuesta del curso es «${levelLabel(task.best)}». ${task.why}`
  if (verdict === 'best') {
    return (
      <div className="mt-3 grid grid-cols-[1rem_minmax(0,1fr)] gap-x-2.5 text-ui leading-snug">
        <CircleCheck aria-hidden className="mt-0.5 size-4 text-ok" />
        <div>
          <p>
            <span className="font-semibold text-ok">Coincide con el curso. </span>
            {task.why}
          </p>
          {task.alternative ? (
            <p className="mt-1.5 text-ink-muted">
              También se puede defender «{levelLabel(task.alternative.level)}». {task.alternative.why}
            </p>
          ) : null}
        </div>
      </div>
    )
  }
  if (verdict === 'alternative') {
    return (
      <div className="mt-3 grid grid-cols-[1rem_minmax(0,1fr)] gap-x-2.5 text-ui leading-snug">
        <Scale aria-hidden className="mt-0.5 size-4 text-warn" />
        <div>
          <p>
            <span className="font-semibold text-warn">Defendible. </span>
            {task.alternative?.why}
          </p>
          <p className="mt-1.5 text-ink-muted">{best}</p>
        </div>
      </div>
    )
  }
  return (
    <div className="mt-3 grid grid-cols-[1rem_minmax(0,1fr)] gap-x-2.5 text-ui leading-snug">
      <CircleX aria-hidden className="mt-0.5 size-4 text-fail" />
      <div>
        <p>
          <span className="font-semibold text-fail">No encaja. </span>
          {task.pitfalls?.[choice] ?? null}
        </p>
        <p className="mt-1.5 text-ink-muted">{best}</p>
      </div>
    </div>
  )
}

/** Eight tasks to place on the autonomy ladder, with feedback per choice. */
export function AutonomySorter() {
  const [choices, setChoices] = useState<ReadonlyMap<string, AutonomyLevel>>(new Map())
  const introId = useId()

  const answered = autonomyTasks.filter((task) => choices.has(task.id))
  const agree = answered.filter((task) => choices.get(task.id) === task.best).length
  const defensible = answered.filter((task) => task.alternative?.level === choices.get(task.id)).length

  const choose = (taskId: string, value: string) => {
    setChoices((current) => {
      const next = new Map(current)
      if (isLevel(value)) {
        next.set(taskId, value)
      } else {
        next.delete(taskId)
      }
      return next
    })
  }

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-rule px-4 py-3 sm:px-5">
        <p id={introId} className="text-sm text-ink-muted">
          Para cada tarea, elige el nivel de autonomía que le darías.
        </p>
        <p className="text-sm text-ink-muted tabular-nums" aria-live="polite">
          {answered.length === 0
            ? `${autonomyTasks.length} tareas sin clasificar`
            : `${answered.length} de ${autonomyTasks.length}: ${agree} ${agree === 1 ? 'coincide' : 'coinciden'} con el curso, ${defensible} ${defensible === 1 ? 'defendible' : 'defendibles'}`}
        </p>
      </div>
      <ol className="flex flex-col" aria-describedby={introId}>
        {autonomyTasks.map((task, index) => {
          const choice = choices.get(task.id)
          return (
            <li key={task.id} className="border-b border-rule px-4 py-4 last:border-b-0 sm:px-5">
              <p className="grid grid-cols-[1.5rem_minmax(0,1fr)] text-ui leading-snug font-medium">
                <span className="text-ink-muted tabular-nums">{index + 1}.</span>
                <span>{task.task}</span>
              </p>
              <div className="mt-2.5 pl-6">
                <ToggleGroup
                  type="single"
                  variant="outline"
                  size="sm"
                  spacing={1}
                  value={choice ?? ''}
                  onValueChange={(value) => choose(task.id, value)}
                  aria-label={`Nivel de autonomía para la tarea ${index + 1}`}
                  className="flex-wrap"
                >
                  {autonomyLevels.map((level) => (
                    <ToggleGroupItem key={level.id} value={level.id}>
                      {level.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                {choice ? <Feedback task={task} choice={choice} /> : null}
              </div>
            </li>
          )
        })}
      </ol>
      <div className="flex items-center border-t border-rule px-4 py-3 sm:px-5">
        <Button variant="ghost" onClick={() => setChoices(new Map())} disabled={answered.length === 0}>
          <RotateCcw data-icon="inline-start" />
          Empezar de nuevo
        </Button>
      </div>
    </div>
  )
}
