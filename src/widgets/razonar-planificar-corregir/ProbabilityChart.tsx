import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { cn } from '@/lib/utils'

export type ChartPoint = { x: number; y: number }

export type ChartSeries = {
  id: string
  label: string
  points: ReadonlyArray<ChartPoint>
  /** strong: the line being read; muted: context lines; reference: a dashed baseline. */
  tone: 'strong' | 'muted' | 'reference'
}

type ProbabilityChartProps = {
  series: ReadonlyArray<ChartSeries>
  xMin: number
  xMax: number
  xTicks: ReadonlyArray<number>
  xLabel: string
  /** The point the learner has selected, highlighted on the strong line. */
  marker?: ChartPoint
  /** Describes what the chart shows for screen readers; the numbers are also in the readout. */
  description: string
}

const DEFAULT_WIDTH = 480
const HEIGHT = 230
const FONT_SIZE = 12
const PLOT = { left: 44, right: 12, top: 12, bottom: 42 }
const Y_TICKS = [0, 0.25, 0.5, 0.75, 1]

const toneClass: Record<ChartSeries['tone'], string> = {
  strong: 'stroke-ink',
  muted: 'stroke-rule-strong',
  reference: 'stroke-ink-muted',
}

const toneWidth: Record<ChartSeries['tone'], number> = { strong: 2.5, muted: 1.5, reference: 1.5 }

export function formatPercent(value: number, digits = 1): string {
  return value.toLocaleString('es-ES', { style: 'percent', maximumFractionDigits: digits })
}

/**
 * Tracks an element's rendered width, so the chart's coordinates match CSS pixels
 * and its labels keep the same size on a phone and on a desktop.
 */
function useWidth<T extends Element>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(DEFAULT_WIDTH)
  useEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) {
        setWidth(Math.round(entry.contentRect.width))
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

/** A probability (0 to 1) against a count, drawn as SVG lines with a legend. */
export function ProbabilityChart({ series, xMin, xMax, xTicks, xLabel, marker, description }: ProbabilityChartProps) {
  const [containerRef, width] = useWidth<HTMLDivElement>()
  const plotWidth = width - PLOT.left - PLOT.right
  const plotHeight = HEIGHT - PLOT.top - PLOT.bottom
  const sx = (x: number) => PLOT.left + ((x - xMin) / (xMax - xMin)) * plotWidth
  const sy = (y: number) => PLOT.top + (1 - y) * plotHeight
  const path = (points: ReadonlyArray<ChartPoint>) =>
    points
      .map((point, index) => `${index === 0 ? 'M' : 'L'}${sx(point.x).toFixed(1)},${sy(point.y).toFixed(1)}`)
      .join('')
  // Context lines first, so the strong line is drawn on top.
  const ordered = [...series].sort((a, b) => Number(a.tone === 'strong') - Number(b.tone === 'strong'))

  return (
    <figure className="max-w-xl">
      <div ref={containerRef}>
        <svg viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={description} className="block h-auto w-full">
          {Y_TICKS.map((tick) => (
            <g key={tick}>
              <line
                x1={PLOT.left}
                x2={width - PLOT.right}
                y1={sy(tick)}
                y2={sy(tick)}
                className={tick === 0 ? 'stroke-rule-strong' : 'stroke-rule'}
                strokeWidth={1}
              />
              <text x={PLOT.left - 8} y={sy(tick) + 4} textAnchor="end" className="fill-ink-muted" fontSize={FONT_SIZE}>
                {formatPercent(tick, 0)}
              </text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <text
              key={tick}
              x={sx(tick)}
              y={HEIGHT - PLOT.bottom + 18}
              textAnchor="middle"
              className="fill-ink-muted"
              fontSize={FONT_SIZE}
            >
              {tick}
            </text>
          ))}
          <text
            x={PLOT.left + plotWidth / 2}
            y={HEIGHT - 6}
            textAnchor="middle"
            className="fill-ink-muted"
            fontSize={FONT_SIZE}
          >
            {xLabel}
          </text>
          {marker ? (
            <line
              x1={sx(marker.x)}
              x2={sx(marker.x)}
              y1={PLOT.top}
              y2={HEIGHT - PLOT.bottom}
              className="stroke-rule-strong"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          ) : null}
          {ordered.map((line) => (
            <path
              key={line.id}
              d={path(line.points)}
              fill="none"
              className={toneClass[line.tone]}
              strokeWidth={toneWidth[line.tone]}
              strokeDasharray={line.tone === 'reference' ? '6 4' : undefined}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {marker ? (
            <circle cx={sx(marker.x)} cy={sy(marker.y)} r={5} className="fill-ink stroke-surface" strokeWidth={2} />
          ) : null}
        </svg>
      </div>
      <figcaption className="mt-1 flex flex-wrap gap-x-5 gap-y-1 pl-12 text-sm text-ink-muted">
        {series.map((line) => (
          <span key={line.id} className="inline-flex items-center gap-2">
            <span
              aria-hidden
              className={cn(
                'inline-block w-5 border-t-2',
                line.tone === 'strong' && 'border-ink',
                line.tone === 'muted' && 'border-rule-strong',
                line.tone === 'reference' && 'border-dashed border-ink-muted',
              )}
            />
            <span className={cn(line.tone === 'strong' && 'font-medium text-ink')}>{line.label}</span>
          </span>
        ))}
      </figcaption>
    </figure>
  )
}
