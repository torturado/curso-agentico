import { useEffect, useId } from 'react'
import type { ReactNode } from 'react'
import { useProgress } from '@/course/progress'
import { cn } from '@/lib/utils'
import { ChoiceList } from './ChoiceList'

export type QuizOption = {
  text: ReactNode
  correct?: boolean
  /** Why this option is right or wrong. Every option needs one: wrong answers are where learning happens. */
  why: ReactNode
}

export type QuizQuestion = {
  question: ReactNode
  options: ReadonlyArray<QuizOption>
}

type QuizProps = {
  /** Use the module slug: module completion reads the quiz with that id. */
  id: string
  questions: ReadonlyArray<QuizQuestion>
}

function QuizItem({ quizId, index, item }: { quizId: string; index: number; item: QuizQuestion }) {
  const answer = useProgress((state) => state.quizAnswers[quizId]?.[index])
  const answerQuestion = useProgress((state) => state.answerQuestion)
  const correctIndex = item.options.findIndex((option) => option.correct === true)
  if (correctIndex === -1 || item.options.filter((option) => option.correct === true).length !== 1) {
    throw new Error(`La pregunta ${index + 1} del cuestionario "${quizId}" debe tener exactamente una opción correcta.`)
  }
  const chosen = answer?.option
  const feedback = chosen === undefined ? undefined : item.options[chosen]

  return (
    <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2">
      <span className="type-label pt-0.5 text-ink-muted tabular-nums">{index + 1}.</span>
      <div className="min-w-0">
        <div className="text-body leading-snug font-medium">{item.question}</div>
        <div className="mt-3">
          <ChoiceList
            name={`${quizId}-${index}`}
            shuffleKey={`${quizId}-${index}`}
            options={item.options.map((option) => option.text)}
            chosen={chosen}
            correct={correctIndex}
            reveal={chosen !== undefined}
            onChoose={(option) => answerQuestion(quizId, index, { option, correct: option === correctIndex })}
          />
        </div>
        {feedback ? (
          <div aria-live="polite" className="mt-3 text-ui leading-relaxed">
            <span className={cn('font-semibold', feedback.correct ? 'text-ok' : 'text-fail')}>
              {feedback.correct ? 'Correcto. ' : 'No. '}
            </span>
            {feedback.why}
            {feedback.correct ? null : <span className="text-ink-muted"> Prueba otra opción.</span>}
          </div>
        ) : null}
      </div>
    </li>
  )
}

/** End-of-module retrieval practice with an explanation for every option. */
export function Quiz({ id, questions }: QuizProps) {
  const registerQuiz = useProgress((state) => state.registerQuiz)
  const answers = useProgress((state) => state.quizAnswers[id])
  const headingId = useId()
  useEffect(() => registerQuiz(id, questions.length), [id, questions.length, registerQuiz])
  const right = questions.filter((_question, index) => answers?.[index]?.correct === true).length

  return (
    <section aria-labelledby={headingId} className="lesson-wide mt-14 border-t-2 border-ink pt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id={headingId} className="type-heading text-h2">
          Comprueba lo que sabes
        </h2>
        <p className="text-sm text-ink-muted tabular-nums" aria-live="polite">
          {right} de {questions.length} correctas
        </p>
      </div>
      <p className="mt-2 max-w-lesson text-ui text-ink-muted">
        Responde sin volver arriba. Cada opción explica por qué es o no es la respuesta; el módulo cuenta como
        completado cuando aciertas todas.
      </p>
      <ol className="mt-6 flex max-w-lesson flex-col gap-8">
        {questions.map((item, index) => (
          // Questions are a fixed list authored in order; their position is their identity.
          // oxlint-disable-next-line react/no-array-index-key
          <QuizItem key={index} quizId={id} index={index} item={item} />
        ))}
      </ol>
    </section>
  )
}
