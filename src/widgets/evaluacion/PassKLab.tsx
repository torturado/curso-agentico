import { useId, useState } from 'react'
import { Slider } from '@/components/ui/slider'
import { cn } from '@/lib/utils'
import { TRIALS, agentScores, agents, formatScore, successes, taskScores } from './pass-k'
import type { AgentRecord } from './pass-k'

const K_VALUES = Array.from({ length: TRIALS }, (_value, index) => index + 1)

const chart = { width: 300, height: 168, left: 30, right: 56, top: 10, bottom: 26 } as const
const plotWidth = chart.width - chart.left - chart.right
const plotHeight = chart.height - chart.top - chart.bottom

function x(k: number): number {
  return chart.left + ((k - 1) / (TRIALS - 1)) * plotWidth
}

function y(value: number): number {
  return chart.top + (1 - value) * plotHeight
}

function points(values: Array<number>): string {
  return values.map((value, index) => `${x(index + 1)},${y(value)}`).join(' ')
}

/** Keeps the two end labels from overlapping when the curves end close together. */
function labelPositions(top: number, bottom: number): [number, number] {
  const gap = 12
  if (bottom - top >= gap) {
    return [top, bottom]
  }
  const middle = (top + bottom) / 2
  return [middle - gap / 2, middle + gap / 2]
}

function CurveChart({ agent, k }: { agent: AgentRecord; k: number }) {
  const series = K_VALUES.map((value) => agentScores(agent, value))
  const passAt = series.map((score) => score.passAt)
  const passHat = series.map((score) => score.passHat)
  const current = series[k - 1] ?? { passAt: 0, passHat: 0 }
  const first = series[0] ?? current
  const last = series.at(-1) ?? current
  const [atLabelY, hatLabelY] = labelPositions(y(last.passAt), y(last.passHat))
  const gapArea = `${points(passAt)} ${passHat
    .map((value, index) => `${x(index + 1)},${y(value)}`)
    .toReversed()
    .join(' ')}`

  return (
    <svg
      viewBox={`0 0 ${chart.width} ${chart.height}`}
      role="img"
      aria-label={`Agente ${agent.id}: pass@k pasa de ${formatScore(first.passAt)} con k = 1 a ${formatScore(last.passAt)} con k = ${TRIALS}; pass^k pasa de ${formatScore(first.passHat)} a ${formatScore(last.passHat)}.`}
      className="w-full"
    >
      {[0, 0.5, 1].map((tick) => (
        <g key={tick}>
          <line x1={chart.left} x2={chart.left + plotWidth} y1={y(tick)} y2={y(tick)} className="stroke-rule" />
          <text x={chart.left - 6} y={y(tick) + 3.5} textAnchor="end" fontSize={10} className="fill-ink-muted">
            {tick.toLocaleString('es-ES')}
          </text>
        </g>
      ))}
      {K_VALUES.map((value) => (
        <text
          key={value}
          x={x(value)}
          y={chart.height - 10}
          textAnchor="middle"
          fontSize={10}
          className={value === k ? 'fill-ink font-semibold' : 'fill-ink-muted'}
        >
          {value}
        </text>
      ))}
      <polygon points={gapArea} className="fill-ink/8" />
      <line
        x1={x(k)}
        x2={x(k)}
        y1={chart.top}
        y2={chart.top + plotHeight}
        className="stroke-rule-strong"
        strokeDasharray="2 3"
      />
      <polyline points={points(passAt)} fill="none" strokeWidth={2} className="stroke-ink" />
      <polyline points={points(passHat)} fill="none" strokeWidth={2} strokeDasharray="5 4" className="stroke-ink" />
      <circle cx={x(k)} cy={y(current.passAt)} r={3.5} strokeWidth={2} className="fill-surface stroke-ink" />
      <circle cx={x(k)} cy={y(current.passHat)} r={3.5} strokeWidth={2} className="fill-surface stroke-ink" />
      <text x={chart.left + plotWidth + 6} y={atLabelY + 3.5} fontSize={10} className="fill-ink">
        pass@k
      </text>
      <text x={chart.left + plotWidth + 6} y={hatLabelY + 3.5} fontSize={10} className="fill-ink">
        pass^k
      </text>
    </svg>
  )
}

function AgentPanel({ agent, k }: { agent: AgentRecord; k: number }) {
  const mean = agentScores(agent, k)
  const passAtOne = agentScores(agent, 1).passAt
  return (
    <section aria-label={`Agente ${agent.id}`} className="min-w-0 px-4 py-4 sm:px-5">
      <h3 className="type-heading text-h3">Agente {agent.id}</h3>
      <p className="text-sm text-ink-muted">
        {agent.description} pass@1 = {formatScore(passAtOne)}.
      </p>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-x-2 gap-y-1.5 text-sm">
        <span className="text-xs text-ink-muted">Tarea</span>
        <span className="text-xs text-ink-muted">{TRIALS} ensayos</span>
        <span className="text-right text-xs text-ink-muted">pass@{k}</span>
        <span className="text-right text-xs text-ink-muted">pass^{k}</span>
        {agent.tasks.map((task) => {
          const scores = taskScores(task, k)
          return (
            <div key={task.name} className="contents">
              <span className="leading-tight">{task.name}</span>
              {/* Two rows of marks keep the column narrow enough that task names never break mid-word. */}
              <span
                className="grid w-max gap-0.5"
                style={{ gridTemplateColumns: `repeat(${Math.ceil(TRIALS / 2)}, 0.5rem)` }}
              >
                <span className="sr-only">
                  {successes(task)} de {TRIALS} ensayos correctos
                </span>
                {task.trials.map((passed, index) => (
                  <span
                    // Trials have no identity beyond their position in the run.
                    // oxlint-disable-next-line react/no-array-index-key
                    key={index}
                    aria-hidden
                    className={cn('size-2 rounded-sm', passed ? 'bg-ok' : 'border border-rule-strong')}
                  />
                ))}
              </span>
              <span className="text-right tabular-nums">{formatScore(scores.passAt)}</span>
              <span className="text-right tabular-nums">{formatScore(scores.passHat)}</span>
            </div>
          )
        })}
        <span className="border-t border-rule pt-1.5 font-medium">Media</span>
        <span className="border-t border-rule pt-1.5" />
        <span className="border-t border-rule pt-1.5 text-right font-medium tabular-nums">
          {formatScore(mean.passAt)}
        </span>
        <span className="border-t border-rule pt-1.5 text-right font-medium tabular-nums">
          {formatScore(mean.passHat)}
        </span>
      </div>
      <div className="mt-4">
        <CurveChart agent={agent} k={k} />
      </div>
    </section>
  )
}

export function PassKLab() {
  const [k, setK] = useState(1)
  const labelId = useId()
  const [first, second] = agents
  if (!first || !second) {
    return null
  }
  const a = agentScores(first, k)
  const b = agentScores(second, k)

  return (
    <div className="@container">
      <div className="border-b border-rule px-4 py-4 sm:px-5">
        <fieldset aria-describedby={labelId} className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <legend className="sr-only">Intentos por tarea, k</legend>
          <p id={labelId} aria-live="polite" className="text-ui font-medium tabular-nums">
            Intentos por tarea: <span className="whitespace-nowrap">k = {k}</span>
          </p>
          <Slider
            aria-label="Intentos por tarea, k"
            min={1}
            max={TRIALS}
            step={1}
            value={[k]}
            onValueChange={(values) => setK(values[0] ?? 1)}
            className="max-w-xs min-w-40 flex-1"
          />
        </fieldset>
        <p className="mt-2 text-sm text-ink-muted">
          pass@k: probabilidad de que al menos uno de k intentos salga bien. pass^k: probabilidad de que salgan bien los
          k. Cada tarea se calcula con sus {TRIALS} ensayos y después se hace la media.
        </p>
      </div>
      {/* Split on the widget's own width (in rem), so larger text stacks the panels instead of squeezing them. */}
      <div className="grid divide-y divide-rule @2xl:grid-cols-2 @2xl:divide-x @2xl:divide-y-0">
        <AgentPanel agent={first} k={k} />
        <AgentPanel agent={second} k={k} />
      </div>
      <p aria-live="polite" className="border-t border-rule px-4 py-3 text-ui sm:px-5">
        {k === 1
          ? 'Con k = 1, pass@1 y pass^1 valen lo mismo (c / n) y los dos agentes empatan. Sube k.'
          : `Con k = ${k}, A gana en pass@${k} (${formatScore(a.passAt)} frente a ${formatScore(b.passAt)}) y B gana en pass^${k} (${formatScore(b.passHat)} frente a ${formatScore(a.passHat)}). La distancia entre las dos métricas es ${formatScore(a.passAt - a.passHat)} en A y ${formatScore(b.passAt - b.passHat)} en B.`}
      </p>
    </div>
  )
}
