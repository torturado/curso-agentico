import { ChevronLeft, ChevronRight, ChevronsRight, RotateCcw } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { MessageView } from '@/components/trace/Trace'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { CodeLines } from '@/widgets/llamadas-a-herramientas/CodeLines'
import { parties, scenarios } from './mcp-exchange'
import type { ExchangeStep, Party, ScenarioId } from './mcp-exchange'

const partyNoun = new Map(parties.map((party) => [party.id, party.noun]))

function route(step: ExchangeStep): string {
  return `Del ${partyNoun.get(step.from) ?? step.from} al ${partyNoun.get(step.to) ?? step.to}`
}

function PartyCell({ id, label, step }: { id: Party; label: string; step: ExchangeStep }) {
  const role = id === step.from ? 'envía' : id === step.to ? 'recibe' : null
  return (
    <div
      className={cn(
        'flex h-full min-w-0 flex-col items-center justify-center rounded-md border bg-surface px-1 py-1.5',
        role ? 'border-ink' : 'border-rule text-ink-muted',
      )}
    >
      <span className={cn('text-xs leading-tight sm:text-sm', role && 'font-semibold')}>{label}</span>
      <span className="text-xs text-ink-muted">{role ?? ' '}</span>
    </div>
  )
}

/** Who sends and who receives the current message. The host and its MCP client are one program. */
function PartyStrip({ step }: { step: ExchangeStep }) {
  const cell = (id: Party) => {
    const party = parties.find((each) => each.id === id)
    return party ? <PartyCell id={party.id} label={party.label} step={step} /> : null
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2fr_minmax(0,1fr)] gap-1 text-center" aria-hidden>
      {cell('usuario')}
      {cell('modelo')}
      <div className="flex flex-col rounded-lg border border-dashed border-rule-strong bg-sunken p-1">
        <p className="pb-1 text-xs text-ink-muted">Host</p>
        <div className="grid flex-1 grid-cols-2 gap-1">
          {cell('host')}
          {cell('cliente')}
        </div>
      </div>
      {cell('servidor')}
    </div>
  )
}

function StepRow({ step, index, current }: { step: ExchangeStep; index: number; current: boolean }) {
  return (
    <div className={cn('grid grid-cols-[3px_minmax(0,1fr)] gap-x-3', !current && 'opacity-70')}>
      <span aria-hidden className={cn('rounded-full', current ? 'bg-ink' : 'bg-rule-strong')} />
      <div className="min-w-0 py-0.5">
        <p className="text-sm text-ink-muted">
          <span className="tabular-nums">{index + 1}.</span> {route(step)}
        </p>
        <p className="text-ui font-medium leading-snug">{step.title}</p>
        <p className="mt-0.5 text-sm leading-snug text-ink-muted">{step.note}</p>
        <div className="mt-2">
          {step.body.kind === 'json' ? (
            <CodeLines body={{ kind: 'json', value: step.body.value }} highlight={step.body.highlight ?? null} />
          ) : (
            <MessageView message={step.body.message} />
          )}
        </div>
      </div>
    </div>
  )
}

/** Steps through one MCP exchange at a time, keeping earlier messages visible above the current one. */
export function McpExchangeStepper() {
  const [scenarioId, setScenarioId] = useState<ScenarioId>('correcta')
  const [cursor, setCursor] = useState(1)
  const scenarioLabelId = useId()
  const nextRef = useRef<HTMLButtonElement>(null)
  const restartRef = useRef<HTMLButtonElement>(null)
  const scenario = scenarios.find((each) => each.id === scenarioId) ?? scenarios[0]
  if (!scenario) {
    return null
  }
  const steps = scenario.steps
  const shown = steps.slice(0, cursor)
  const currentStep = shown.at(-1)
  const atEnd = cursor >= steps.length

  // A step button that disables itself would drop keyboard focus, so focus moves to the control that still works.
  const goTo = (target: number) => {
    const next = Math.min(steps.length, Math.max(1, target))
    setCursor(next)
    if (next >= steps.length) {
      restartRef.current?.focus()
    } else if (next <= 1) {
      nextRef.current?.focus()
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-2 border-b border-rule px-4 py-4 sm:px-5">
        <p id={scenarioLabelId} className="text-sm text-ink-muted">
          Variante
        </p>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={scenarioId}
          onValueChange={(value) => {
            const next = scenarios.find((each) => each.id === value)
            if (next) {
              setScenarioId(next.id)
              setCursor(1)
            }
          }}
          aria-labelledby={scenarioLabelId}
          className="flex-wrap"
        >
          {scenarios.map((each) => (
            <ToggleGroupItem key={each.id} value={each.id}>
              {each.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-ui leading-snug">{scenario.summary}</p>
      </div>

      {currentStep ? (
        <div className="border-b border-rule px-4 py-3 sm:px-5">
          <PartyStrip step={currentStep} />
          <p className="mt-2 text-sm text-ink-muted" aria-live="polite">
            Paso {cursor} de {steps.length}. {route(currentStep)}. El host es tu aplicación: el harness y un cliente MCP
            por cada servidor conectado.
          </p>
        </div>
      ) : null}

      <ol className="flex flex-col gap-5 px-4 py-4 sm:px-5" aria-label="Mensajes del intercambio">
        {shown.map((step, index) => (
          <li key={`${scenario.id}-${step.title}`}>
            <StepRow step={step} index={index} current={index === shown.length - 1} />
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-center gap-2 border-t border-rule px-4 py-3 sm:px-5">
        <Button
          variant="outline"
          size="icon"
          aria-label="Paso anterior"
          onClick={() => goTo(cursor - 1)}
          disabled={cursor <= 1}
        >
          <ChevronLeft />
        </Button>
        <Button ref={nextRef} onClick={() => goTo(cursor + 1)} disabled={atEnd}>
          Siguiente
          <ChevronRight data-icon="inline-end" />
        </Button>
        <Button variant="outline" onClick={() => goTo(steps.length)} disabled={atEnd}>
          Hasta el final
          <ChevronsRight data-icon="inline-end" />
        </Button>
        <Button ref={restartRef} variant="ghost" onClick={() => goTo(1)} className="ml-auto">
          <RotateCcw data-icon="inline-start" />
          Volver al principio
        </Button>
      </div>
    </div>
  )
}
