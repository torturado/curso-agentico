import { CircleCheck, CircleX } from 'lucide-react'
import { useId } from 'react'
import type { ReactNode } from 'react'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { cn } from '@/lib/utils'

type ChoiceListProps = {
  name: string
  options: ReadonlyArray<ReactNode>
  chosen: number | undefined
  /** Index of the right option; marks are only shown once `reveal` is true. */
  correct: number
  reveal: boolean
  disabled?: boolean
  onChoose: (option: number) => void
}

/** A radio list whose options are marked right or wrong after the learner commits. */
export function ChoiceList({ name, options, chosen, correct, reveal, disabled, onChoose }: ChoiceListProps) {
  const baseId = useId()
  return (
    <RadioGroup
      name={name}
      value={chosen === undefined ? '' : String(chosen)}
      onValueChange={(value) => onChoose(Number(value))}
      disabled={disabled}
      className="gap-1.5"
    >
      {options.map((option, index) => {
        const id = `${baseId}-${index}`
        const isChosen = chosen === index
        const isRight = index === correct
        return (
          <div
            key={id}
            className={cn(
              'grid grid-cols-[1rem_1fr_1rem] items-start gap-x-3 rounded-md border px-3 py-2.5 transition-colors',
              reveal && isChosen && isRight && 'border-ok/50 bg-ok/8',
              reveal && isChosen && !isRight && 'border-fail/50 bg-fail/8',
              !(reveal && isChosen) && 'border-rule hover:border-rule-strong',
            )}
          >
            <RadioGroupItem id={id} value={String(index)} className="mt-1" />
            <label htmlFor={id} className="cursor-pointer text-ui leading-snug">
              {option}
            </label>
            {reveal && isChosen ? (
              isRight ? (
                <CircleCheck aria-label="Correcta" className="mt-0.5 size-4 text-ok" />
              ) : (
                <CircleX aria-label="Incorrecta" className="mt-0.5 size-4 text-fail" />
              )
            ) : (
              <span />
            )}
          </div>
        )
      })}
    </RadioGroup>
  )
}
