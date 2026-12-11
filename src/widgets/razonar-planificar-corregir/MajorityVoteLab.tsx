import { useId, useMemo, useState } from 'react'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Slider } from '@/components/ui/slider'
import { cn } from '@/lib/utils'
import { ProbabilityChart, formatPercent } from './ProbabilityChart'
import type { ChartPoint } from './ProbabilityChart'
import { sameWrongAnswer, voteAccuracy, wrongAnswerSpreads } from './voting'
import type { WrongAnswerSpread } from './voting'

const MAX_SAMPLES = 31
const SAMPLE_COUNTS = Array.from({ length: (MAX_SAMPLES + 1) / 2 }, (_, index) => index * 2 + 1)
const WRONG_LABELS = ['A', 'B', 'C', 'D']

function findSpread(id: string): WrongAnswerSpread {
  return wrongAnswerSpreads.find((spread) => spread.id === id) ?? sameWrongAnswer
}

function AnswerBars({ p, spread }: { p: number; spread: WrongAnswerSpread }) {
  const rows = [
    { label: 'Correcta', value: p, right: true },
    ...spread.shares.map((share, index) => ({
      label: spread.shares.length === 1 ? 'Incorrecta' : `Incorrecta ${WRONG_LABELS[index] ?? index + 1}`,
      value: (1 - p) * share,
      right: false,
    })),
  ]
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-sm">
      {rows.map((row) => (
        <div key={row.label} className="contents">
          <span className={cn(row.right ? 'font-medium text-ink' : 'text-ink-muted')}>{row.label}</span>
          <span className="h-2.5 rounded-sm bg-sunken">
            <span
              className={cn('block h-full rounded-sm', row.right ? 'bg-ok' : 'bg-fail/70')}
              style={{ width: `${(row.value * 100).toFixed(2)}%` }}
            />
          </span>
          <span className="text-right tabular-nums">{formatPercent(row.value)}</span>
        </div>
      ))}
    </div>
  )
}

export function MajorityVoteLab() {
  const [pPercent, setPPercent] = useState(40)
  const [samples, setSamples] = useState(15)
  const [spreadId, setSpreadId] = useState<WrongAnswerSpread['id']>('uno')
  const baseId = useId()
  const p = pPercent / 100
  const spread = findSpread(spreadId)

  const curve = useMemo<Array<ChartPoint>>(
    () => SAMPLE_COUNTS.map((count) => ({ x: count, y: voteAccuracy(p, spread.shares, count) })),
    [p, spread],
  )
  const accuracy = curve.find((point) => point.x === samples)?.y ?? p
  const topWrong = (1 - p) * Math.max(...spread.shares)
  // Percentages come from a slider in steps of 5, so a tie can be exact up to rounding.
  const margin = Math.abs(p - topWrong) < 1e-9 ? 0 : p - topWrong
  const verdict =
    margin > 0
      ? {
          tone: 'text-ok',
          head: 'Votar ayuda.',
          text: `La respuesta correcta (${formatPercent(p)}) sale más a menudo que cualquier incorrecta (la más frecuente, ${formatPercent(topWrong)}). Con más muestras, la mayoría tiende a la correcta.`,
        }
      : margin < 0
        ? {
            tone: 'text-fail',
            head: 'Votar empeora.',
            text: `La incorrecta más frecuente (${formatPercent(topWrong)}) sale más a menudo que la correcta (${formatPercent(p)}). Con más muestras, la mayoría tiende a esa respuesta incorrecta.`,
          }
        : {
            tone: 'text-warn',
            head: 'Votar no decide nada.',
            text: `La correcta y la incorrecta más frecuente salen igual de a menudo (${formatPercent(p)}). Más muestras no inclinan la votación hacia ninguna.`,
          }

  return (
    <div>
      <div className="grid gap-x-8 gap-y-5 border-b border-rule px-4 py-4 sm:grid-cols-2 sm:px-5">
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 text-ui">
            Cada muestra acierta con probabilidad{' '}
            <span className="font-medium whitespace-nowrap tabular-nums">p = {formatPercent(p)}</span>
          </legend>
          <Slider
            aria-label="Probabilidad de que cada muestra acierte"
            aria-valuetext={formatPercent(p)}
            min={5}
            max={95}
            step={5}
            value={[pPercent]}
            onValueChange={(values) => setPPercent(values[0] ?? 40)}
          />
        </fieldset>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 text-ui">
            Muestras por votación: <span className="font-medium whitespace-nowrap tabular-nums">N = {samples}</span>
          </legend>
          <Slider
            aria-label="Muestras por votación, N"
            min={1}
            max={MAX_SAMPLES}
            step={2}
            value={[samples]}
            onValueChange={(values) => setSamples(values[0] ?? 15)}
          />
        </fieldset>
        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-ui">Qué responde el modelo cuando falla</legend>
          <RadioGroup
            value={spreadId}
            onValueChange={(value) => setSpreadId(findSpread(value).id)}
            className="gap-2 sm:grid-cols-3"
          >
            {wrongAnswerSpreads.map((option) => {
              const id = `${baseId}-${option.id}`
              return (
                <div key={option.id} className="flex items-start gap-2.5">
                  <RadioGroupItem id={id} value={option.id} className="mt-1" />
                  <label htmlFor={id} className="min-w-0 cursor-pointer text-ui leading-snug">
                    {option.label}
                    <span className="block text-sm text-ink-muted">{option.detail}</span>
                  </label>
                </div>
              )
            })}
          </RadioGroup>
        </fieldset>
      </div>

      <div className="grid gap-x-8 gap-y-6 px-4 py-4 sm:px-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div>
          <p className="type-label mb-3 text-sm text-ink-muted">Respuestas de una sola muestra</p>
          <AnswerBars p={p} spread={spread} />
          <p aria-live="polite" className="mt-4 text-ui leading-snug">
            <span className={cn('font-semibold', verdict.tone)}>{verdict.head}</span> {verdict.text}
          </p>
        </div>
        <div>
          <p className="type-label mb-3 text-sm text-ink-muted">Probabilidad de que la votación acierte</p>
          <ProbabilityChart
            series={[
              { id: 'voto', label: 'Votando con N muestras', points: curve, tone: 'strong' },
              {
                id: 'una',
                label: 'Una sola muestra',
                points: [
                  { x: 1, y: p },
                  { x: MAX_SAMPLES, y: p },
                ],
                tone: 'reference',
              },
            ]}
            xMin={1}
            xMax={MAX_SAMPLES}
            xTicks={[1, 5, 11, 15, 21, 25, 31]}
            xLabel="Muestras por votación (N, impar)"
            marker={{ x: samples, y: accuracy }}
            description={`Probabilidad de acertar votando, de N = 1 a N = ${MAX_SAMPLES}, con p = ${formatPercent(p)}.`}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 border-t border-rule px-4 py-3 sm:px-5">
        <p aria-live="polite" className="text-ui">
          Una muestra acierta el <span className="font-medium tabular-nums">{formatPercent(p)}</span>. Votando con{' '}
          {samples} {samples === 1 ? 'muestra' : 'muestras'}, la votación acierta el{' '}
          <span className="font-medium tabular-nums">{formatPercent(accuracy)}</span>.
        </p>
        <p className="text-sm text-ink-muted">
          Cálculo exacto en el navegador: se enumeran todos los repartos posibles de los N votos. N es impar, y si la
          correcta empata en cabeza con otras, el empate se resuelve al azar.
        </p>
      </div>
    </div>
  )
}
