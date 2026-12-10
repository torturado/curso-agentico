import { Eye } from 'lucide-react'
import { useId } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { useProgress } from '@/course/progress'
import { ChoiceList } from './ChoiceList'

type PredictProps = {
  /** Unique across the course, e.g. "harness-sin-max-steps". */
  id: string
  question: ReactNode
  options: ReadonlyArray<ReactNode>
  /** Index of the option that matches what actually happens. */
  answer: number
  /** The explanation, shown only after the learner commits to a prediction. */
  children: ReactNode
}

/**
 * Predict, then observe, then explain. The learner commits to an answer before
 * the explanation appears, which is what makes the explanation stick.
 */
export function Predict({ id, question, options, answer, children }: PredictProps) {
  const chosen = useProgress((state) => state.predictions[id])
  const choosePrediction = useProgress((state) => state.choosePrediction)
  const clearPrediction = useProgress((state) => state.clearPrediction)
  const headingId = useId()
  const committed = chosen !== undefined

  return (
    <section
      aria-labelledby={headingId}
      className="my-8 rounded-lg border border-rule-strong bg-surface px-4 py-4 sm:px-5"
    >
      <div className="flex items-start gap-2.5">
        <Eye aria-hidden className="mt-1 size-4 shrink-0 text-wire-system" />
        <div className="min-w-0 flex-1">
          <p className="type-label text-sm text-wire-system">Predice antes de seguir</p>
          <div id={headingId} className="mt-1 text-body leading-snug font-medium">
            {question}
          </div>
        </div>
      </div>
      <div className="mt-3">
        <ChoiceList
          name={id}
          shuffleKey={id}
          options={options}
          chosen={chosen}
          correct={answer}
          reveal={committed}
          disabled={committed}
          onChoose={(option) => choosePrediction(id, option)}
        />
      </div>
      {committed ? (
        <div aria-live="polite" className="mt-4 border-t border-rule pt-4">
          <p className="text-ui font-medium">
            {chosen === answer ? 'Tu predicción era correcta.' : 'No es lo que pasa.'}
          </p>
          <div className="prose-lesson mt-2 text-ui">{children}</div>
          <Button variant="ghost" size="sm" className="mt-2 -ml-2" onClick={() => clearPrediction(id)}>
            Volver a predecir
          </Button>
        </div>
      ) : null}
    </section>
  )
}
