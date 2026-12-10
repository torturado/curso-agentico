import { CircleCheck, CircleX } from 'lucide-react'
import { useId, useMemo } from 'react'
import type { ReactNode } from 'react'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { cn } from '@/lib/utils'

/**
 * A fixed pseudo-random order derived from `key`: the same on every visit, so a
 * stored answer keeps its place, but the right option's position follows no
 * pattern a learner could exploit.
 */
function shuffledOrder(length: number, key: string): Array<number> {
  let state = 2_166_136_261
  for (let index = 0; index < key.length; index += 1) {
    state = Math.imul(state ^ key.charCodeAt(index), 16_777_619)
  }
  const next = () => {
    state = (state + 0x6d_2b_79_f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
  const order = Array.from({ length }, (_, index) => index)
  for (let index = length - 1; index > 0; index -= 1) {
    const swap = Math.floor(next() * (index + 1))
    const current = order[index]
    const other = order[swap]
    if (current !== undefined && other !== undefined) {
      order[index] = other
      order[swap] = current
    }
  }
  return order
}

type ChoiceListProps = {
  name: string
  /**
   * Seeds the display order of the options; use an id that is stable for this
   * question. Omit it to keep the authored order, as for a fixed pair of choices.
   */
  shuffleKey?: string
  options: ReadonlyArray<ReactNode>
  chosen: number | undefined
  /** Index of the right option; marks are only shown once `reveal` is true. */
  correct: number
  reveal: boolean
  disabled?: boolean
  onChoose: (option: number) => void
}

/** A radio list whose options are marked right or wrong after the learner commits. */
export function ChoiceList({
  name,
  shuffleKey,
  options,
  chosen,
  correct,
  reveal,
  disabled,
  onChoose,
}: ChoiceListProps) {
  const baseId = useId()
  const order = useMemo(
    () =>
      shuffleKey === undefined
        ? Array.from({ length: options.length }, (_, index) => index)
        : shuffledOrder(options.length, shuffleKey),
    [options.length, shuffleKey],
  )
  return (
    <RadioGroup
      name={name}
      value={chosen === undefined ? '' : String(chosen)}
      onValueChange={(value) => onChoose(Number(value))}
      disabled={disabled}
      className="gap-1.5"
    >
      {order.map((index) => {
        const option = options[index]
        const id = `${baseId}-${index}`
        const isChosen = chosen === index
        const isRight = index === correct
        return (
          <div
            key={id}
            className={cn(
              'grid grid-cols-[1rem_minmax(0,1fr)_1rem] items-start gap-x-3 rounded-md border px-3 py-2.5 transition-colors',
              reveal && isChosen && isRight && 'border-ok/50 bg-ok/8',
              reveal && isChosen && !isRight && 'border-fail/50 bg-fail/8',
              !(reveal && isChosen) && 'border-rule hover:border-rule-strong',
            )}
          >
            <RadioGroupItem id={id} value={String(index)} className="mt-1" />
            <label htmlFor={id} className="cursor-pointer text-ui leading-snug wrap-break-word">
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
