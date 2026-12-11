import { RotateCcw } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { roleStyle } from '@/components/trace/roles'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { formatCount, useTokenCounter } from '@/lib/tokens'
import { cn } from '@/lib/utils'
import {
  MIN_CACHED_PREFIX,
  PRICES,
  buildRequest,
  callPoints,
  canCompact,
  canEditOldResult,
  compactableThrough,
  initialHarness,
  reportCall,
} from './prefix-cache'
import type { CallReport, HarnessState, Segment, SegmentStatus } from './prefix-cache'

type Change = 'first' | 'next' | 'edit' | 'rotate' | 'compact'

type Call = { state: HarnessState; change: Change }

const changeLabel: Record<Change, string> = {
  first: 'Primera llamada',
  next: 'Siguiente llamada',
  edit: 'Resultado antiguo actualizado',
  rotate: 'Herramientas reordenadas',
  compact: 'Historial compactado',
}

const statusInfo: Record<SegmentStatus, { text: string; tone: string; fill: string }> = {
  cached: { text: 'De la caché', tone: 'text-ok', fill: 'fill-ok' },
  'too-short': { text: 'Igual, pero bajo el mínimo', tone: 'text-warn', fill: 'fill-warn' },
  changed: { text: 'Ha cambiado', tone: 'text-fail', fill: 'fill-fail' },
  moved: { text: 'Ha cambiado de sitio', tone: 'text-fail', fill: 'fill-fail' },
  'after-change': { text: 'Igual, pero tras un cambio', tone: 'text-warn', fill: 'fill-warn' },
  new: { text: 'Nuevo', tone: 'text-ink-muted', fill: 'fill-ink-muted' },
}

function dollars(value: number): string {
  return `${value.toLocaleString('es-ES', { minimumFractionDigits: 5, maximumFractionDigits: 5 })} $`
}

function PromptBar({ report }: { report: CallReport }) {
  const total = Math.max(report.totalTokens, 1)
  const starts = report.segments.map((_item, index) =>
    report.segments.slice(0, index).reduce((sum, item) => sum + item.tokens, 0),
  )
  return (
    <svg
      viewBox="0 0 1000 20"
      preserveAspectRatio="none"
      role="img"
      aria-label={`De ${formatCount(report.totalTokens)} tokens de entrada, ${formatCount(report.readTokens)} salen de la caché.`}
      className="h-5 w-full overflow-hidden rounded-sm"
    >
      {report.segments.map(({ segment, tokens, status }, index) => {
        return (
          <rect
            key={segment.key}
            x={((starts[index] ?? 0) / total) * 1000}
            y={0}
            width={(tokens / total) * 1000}
            height={20}
            className={cn(statusInfo[status].fill, 'stroke-surface')}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        )
      })}
    </svg>
  )
}

function SegmentRow({ segment, tokens, status }: { segment: Segment; tokens: number; status: SegmentStatus }) {
  const style = roleStyle[segment.speaker]
  const info = statusInfo[status]
  return (
    <li className="grid grid-cols-[3px_minmax(0,1fr)] gap-x-3">
      <span aria-hidden className={cn('rounded-full', style.rail)} />
      <div className="min-w-0 py-0.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="whitespace-nowrap">
            <span className={cn('type-label text-sm', style.text)}>{segment.label}</span>
            <span className="ml-2 font-mono text-xs text-ink-muted tabular-nums">{formatCount(tokens)} tokens</span>
          </span>
          <span className={cn('text-sm font-medium', info.tone)}>{info.text}</span>
        </div>
        <p className="truncate text-sm text-ink-muted">{segment.preview}</p>
      </div>
    </li>
  )
}

type ActionProps = {
  label: string
  detail: string
  disabled: boolean
  variant?: 'default' | 'outline'
  onClick: () => void
}

function Action({ label, detail, disabled, variant = 'outline', onClick }: ActionProps) {
  return (
    <div className="flex flex-col items-start gap-1">
      <Button variant={variant} onClick={onClick} disabled={disabled}>
        {label}
      </Button>
      <p className="text-sm leading-snug text-ink-muted">{detail}</p>
    </div>
  )
}

export function PrefixCacheLab() {
  const counter = useTokenCounter()
  const baseId = useId()
  const [calls, setCalls] = useState<Array<Call>>([{ state: initialHarness, change: 'first' }])
  const [timeInSystem, setTimeInSystem] = useState(false)
  const [summaryInSystem, setSummaryInSystem] = useState(false)

  const current = calls.at(-1)?.state ?? initialHarness
  const atEnd = current.position >= callPoints.length - 1
  const turn = callPoints[current.position]?.turn ?? 1

  const reports = useMemo(() => {
    if (!counter) {
      return null
    }
    const requests = calls.map((call) => buildRequest(call.state))
    return requests.map((request, index) => reportCall(counter, index + 1, request, requests.slice(0, index)))
  }, [counter, calls])
  const report = reports?.at(-1)

  const makeCall = (
    change: Change,
    allowed: (state: HarnessState) => boolean,
    update: (state: HarnessState) => HarnessState,
  ) => {
    setCalls((previous) => {
      const last = previous.at(-1)?.state ?? initialHarness
      // Rechecked here so a double click cannot run past the end of the script or repeat a one-off change.
      if (last.position >= callPoints.length - 1 || !allowed(last)) {
        return previous
      }
      const next = update({ ...last, timeInSystem, summaryInSystem, position: last.position + 1 })
      return [...previous, { state: next, change }]
    })
  }

  const reset = () => {
    setCalls([{ state: initialHarness, change: 'first' }])
    setTimeInSystem(false)
    setSummaryInSystem(false)
  }

  const totals = reports?.reduce(
    (sum, item) => ({ cost: sum.cost + item.costUsd, uncached: sum.uncached + item.uncachedCostUsd }),
    { cost: 0, uncached: 0 },
  )

  return (
    <div>
      <div className="flex flex-col gap-4 border-b border-rule px-4 py-4 sm:px-5">
        <p className="text-sm text-ink-muted">
          Cada botón hace la siguiente llamada al modelo; los de cambio la hacen con ese cambio aplicado. Los
          interruptores valen para las llamadas que vengan después.
        </p>
        <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Action
            label="Siguiente llamada"
            variant="default"
            detail="Añade al historial lo que respondió el modelo y el siguiente mensaje."
            disabled={atEnd}
            onClick={() =>
              makeCall(
                'next',
                () => true,
                (state) => state,
              )
            }
          />
          <Action
            label="Actualizar un resultado antiguo"
            detail="Reescribe el resultado de buscar_ultimo_pedido del turno 3: el pedido ya ha salido."
            disabled={atEnd || !canEditOldResult(current)}
            onClick={() => makeCall('edit', canEditOldResult, (state) => ({ ...state, orderResultEdited: true }))}
          />
          <Action
            label="Reordenar las herramientas"
            detail="La lista llega en otro orden, como cuando se construye desde un objeto sin orden fijo."
            disabled={atEnd}
            onClick={() =>
              makeCall(
                'rotate',
                () => true,
                (state) => ({ ...state, toolRotation: state.toolRotation + 1 }),
              )
            }
          />
          <Action
            label="Compactar el historial"
            detail="Resume los turnos antiguos en bloques de cuatro y deja en crudo al menos los dos últimos."
            disabled={atEnd || !canCompact(current)}
            onClick={() =>
              makeCall('compact', canCompact, (state) => ({
                ...state,
                compactedThroughTurn: Math.max(state.compactedThroughTurn, compactableThrough(state)),
              }))
            }
          />
        </div>
        <div className="grid gap-x-8 gap-y-3 border-t border-rule pt-4 sm:grid-cols-2">
          <div className="flex items-start gap-3">
            <Switch id={`${baseId}-time`} checked={timeInSystem} onCheckedChange={setTimeInSystem} className="mt-0.5" />
            <label htmlFor={`${baseId}-time`} className="min-w-0 cursor-pointer text-ui leading-snug">
              Hora actual al principio del prompt de sistema
              <span className="block text-sm text-ink-muted">Los segundos hacen que cambie en cada llamada.</span>
            </label>
          </div>
          <div className="flex items-start gap-3">
            <Switch
              id={`${baseId}-summary`}
              checked={summaryInSystem}
              onCheckedChange={setSummaryInSystem}
              className="mt-0.5"
            />
            <label htmlFor={`${baseId}-summary`} className="min-w-0 cursor-pointer text-ui leading-snug">
              Guardar el resumen dentro del prompt de sistema
              <span className="block text-sm text-ink-muted">Al compactar, en lugar de en un mensaje aparte.</span>
            </label>
          </div>
        </div>
      </div>

      {report && reports && totals ? (
        <>
          <div className="flex flex-col gap-3 border-b border-rule px-4 py-4 sm:px-5">
            <p className="text-ui tabular-nums" aria-live="polite">
              <span className="font-medium">
                Llamada {report.call}, turno {turn}: {changeLabel[calls.at(-1)?.change ?? 'next']}.
              </span>{' '}
              {formatCount(report.totalTokens)} tokens de entrada;{' '}
              {report.plainTokens > 0
                ? `el prompt no llega a ${formatCount(MIN_CACHED_PREFIX)} tokens y no se guarda en caché.`
                : `${formatCount(report.readTokens)} salen de la caché y ${formatCount(report.writtenTokens)} se escriben en ella.`}{' '}
              Coste de entrada: {dollars(report.costUsd)}; sin caché, {dollars(report.uncachedCostUsd)}.
            </p>
            <PromptBar report={report} />
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted" aria-label="Leyenda">
              <li className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-sm bg-ok" /> De la caché
              </li>
              <li className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-sm bg-fail" /> Ha cambiado
              </li>
              <li className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-sm bg-warn" /> Igual, pero no se reutiliza: va tras un
                cambio o el prefijo común no llega a {formatCount(MIN_CACHED_PREFIX)} tokens
              </li>
              <li className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-sm bg-ink-muted" /> Nuevo
              </li>
            </ul>
          </div>

          <section aria-label="Segmentos de la petición" className="border-b border-rule px-4 py-4 sm:px-5">
            <h3 className="type-label mb-3 text-sm text-ink-muted">La petición, en el orden en que se envía</h3>
            <ScrollArea className={cn(report.segments.length > 8 && 'h-96')}>
              <ol className="flex flex-col gap-2.5 pr-3">
                {report.segments.map((item) => (
                  <SegmentRow key={item.segment.key} {...item} />
                ))}
              </ol>
            </ScrollArea>
          </section>
          <section aria-label="Llamadas hechas" className="border-b border-rule px-4 py-4 sm:px-5">
            <h3 className="type-label mb-3 text-sm text-ink-muted">Llamadas, la última primero</h3>
            <ScrollArea className={cn(reports.length > 6 && 'h-56')}>
              <ol className="flex flex-col pr-3 text-sm tabular-nums">
                {reports.toReversed().map((item) => (
                  <li
                    key={item.call}
                    className={cn(
                      'grid grid-cols-[1.75rem_minmax(0,1fr)_auto] gap-x-2 rounded-sm px-1.5 py-1',
                      item.call === reports.length && 'bg-sunken',
                    )}
                  >
                    <span className="text-ink-muted">{item.call}.</span>
                    <span className="min-w-0">
                      {changeLabel[calls[item.call - 1]?.change ?? 'next']}
                      <span className="text-ink-muted">
                        {': '}
                        {formatCount(item.readTokens)} de {formatCount(item.totalTokens)} tokens de la caché
                      </span>
                    </span>
                    <span className="text-right">{dollars(item.costUsd)}</span>
                  </li>
                ))}
              </ol>
            </ScrollArea>
            <p className="mt-3 border-t border-rule pt-3 text-ui tabular-nums">
              Total de {reports.length} {reports.length === 1 ? 'llamada' : 'llamadas'}:{' '}
              <span className="font-medium">{dollars(totals.cost)}</span>. Sin caché, {dollars(totals.uncached)}.
            </p>
          </section>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
            <Button variant="ghost" onClick={reset}>
              <RotateCcw data-icon="inline-start" />
              Empezar de nuevo
            </Button>
            <p className="text-sm text-ink-muted">
              Precios de GPT-6.2 Sol por millón de tokens: {PRICES.input.toLocaleString('es-ES')} $ de entrada,{' '}
              {PRICES.cachedInput.toLocaleString('es-ES', { minimumFractionDigits: 2 })} $ leídos de la caché y{' '}
              {PRICES.cacheWrite.toLocaleString('es-ES', { minimumFractionDigits: 2 })} $ escritos en ella.
              {atEnd ? ' La conversación ha terminado.' : ''}
            </p>
          </div>
        </>
      ) : (
        <p className="px-4 py-6 text-ui text-ink-muted sm:px-5">Cargando el tokenizador…</p>
      )}
    </div>
  )
}
