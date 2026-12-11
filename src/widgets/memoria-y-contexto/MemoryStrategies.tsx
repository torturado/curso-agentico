import { CircleCheck, CircleX, TriangleAlert } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { MessageView, Wire } from '@/components/trace/Trace'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatCount, useTokenCounter } from '@/lib/tokens'
import { cn } from '@/lib/utils'
import { COMPRESSED_SUMMARY_PROMPT, KEY_FACT, RUNNING_SUMMARY_PROMPT, TURN_COUNT, finalAnswer } from './conversation'
import { fullConversation, runStrategy } from './memory-strategies'
import type { StrategyId, StrategyOutcome, SummaryStep } from './memory-strategies'

const ANSWER_RESERVE = 300
const REASONING_RESERVE = 1000
const WINDOW_MIN = 1400
const WINDOW_MAX = 3000

type StrategyInfo = { id: StrategyId; name: string; how: string }

const strategies: Array<StrategyInfo> = [
  { id: 'full', name: 'Historial completo', how: 'Envía todo lo que ha pasado.' },
  { id: 'trim', name: 'Recorte', how: 'Conserva el prompt de sistema y los mensajes más recientes que caben.' },
  {
    id: 'summary',
    name: 'Resumen acumulado y turnos recientes',
    how: 'Un resumen que se actualiza conservando lo importante, más los turnos recientes en crudo.',
  },
  {
    id: 'resummary',
    name: 'Resumen de resúmenes',
    how: 'Cada vez resume el resumen anterior con los turnos nuevos, en menos de 40 palabras.',
  },
]

function describe(strategy: StrategyId, outcome: StrategyOutcome, budget: number): string {
  if (!outcome.fits) {
    return strategy === 'trim'
      ? `No caben ni siquiera el prompt de sistema y la última pregunta: ${formatCount(outcome.tokens)} tokens para ${formatCount(budget)}.`
      : `Necesita ${formatCount(outcome.tokens)} tokens y la entrada tiene ${formatCount(budget)}.`
  }
  const tokens = `${formatCount(outcome.tokens)} tokens`
  const latest = outcome.summaries.at(-1)
  if (latest) {
    return `Envía el prompt de sistema, un resumen de los turnos 1 a ${latest.throughTurn} y los turnos ${latest.throughTurn + 1} a ${TURN_COUNT} en crudo: ${tokens}.`
  }
  if (outcome.omitted > 0) {
    return `Envía el prompt de sistema y los ${outcome.messages.length - 1} mensajes más recientes, y deja fuera ${outcome.omitted}: ${tokens}.`
  }
  return `Cabe todo: envía los ${outcome.messages.length} mensajes, ${tokens}.`
}

function Status({ outcome }: { outcome: StrategyOutcome }) {
  if (!outcome.fits) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-warn">
        <TriangleAlert aria-hidden className="size-3.5" />
        No cabe
      </span>
    )
  }
  return outcome.knowsFact ? (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ok">
      <CircleCheck aria-hidden className="size-3.5" />
      Recuerda la alergia
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-fail">
      <CircleX aria-hidden className="size-3.5" />
      Olvida la alergia
    </span>
  )
}

/** Marks every mention of the key fact so the learner can see whether a summary kept it. */
function Highlighted({ text }: { text: string }): ReactNode {
  const parts = text.split(new RegExp(`(${KEY_FACT})`, 'i'))
  return parts.map((part, index) =>
    part.toLowerCase() === KEY_FACT ? (
      // Split output has no ids; its order is fixed by the text.
      // oxlint-disable-next-line react/no-array-index-key
      <mark key={index} className="rounded-sm bg-ok/15 px-0.5 text-ink">
        {part}
      </mark>
    ) : (
      part
    ),
  )
}

function SummaryChain({ strategy, steps }: { strategy: StrategyId; steps: Array<SummaryStep> }) {
  if (strategy === 'full' || strategy === 'trim') {
    return (
      <p className="text-ui text-ink-muted">Esta estrategia no resume nada: solo decide qué mensajes enteros envía.</p>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="type-label text-sm text-ink-muted">Instrucción del resumidor</p>
        <p className="mt-1 text-ui">{strategy === 'summary' ? RUNNING_SUMMARY_PROMPT : COMPRESSED_SUMMARY_PROMPT}</p>
      </div>
      {steps.length === 0 ? (
        <p className="text-ui text-ink-muted">Con esta ventana cabe todo, así que todavía no ha hecho falta resumir.</p>
      ) : (
        <ol className="flex flex-col gap-3" aria-label="Resúmenes, del más antiguo al más reciente">
          {steps.map((step) => (
            <li key={step.throughTurn} className="rounded-md border border-rule px-3 py-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="type-label text-sm">Resumen de los turnos 1 a {step.throughTurn}</span>
                <span className={cn('text-sm font-medium', step.keepsFact ? 'text-ok' : 'text-fail')}>
                  {step.keepsFact ? 'Conserva la alergia' : 'Ha perdido la alergia'}
                </span>
              </div>
              <p className="mt-1 text-ui leading-snug">
                <Highlighted text={step.text} />
              </p>
            </li>
          ))}
        </ol>
      )}
      <p className="text-sm text-ink-muted">
        Los resúmenes están escritos a mano para reproducir la sobrecompresión: cada pasada con límite de palabras
        vuelve a decidir qué conserva. Un modelo real puede mantener este dato y perder otro, así que comprueba los
        resúmenes con los datos que deban sobrevivir.
      </p>
    </div>
  )
}

function SentMessages({ outcome }: { outcome: Extract<StrategyOutcome, { fits: true }> }) {
  const [system, ...rest] = outcome.messages
  const firstKeptTurn = outcome.summaries.at(-1)?.throughTurn
  return (
    <ol className="flex flex-col gap-3" aria-label="Mensajes enviados al modelo">
      {system ? (
        <li>
          <MessageView message={system} />
        </li>
      ) : null}
      {outcome.omitted > 0 ? (
        <li>
          <Wire speaker="harness" label="nota del simulador">
            <p className="text-ui text-ink-muted">
              {firstKeptTurn === undefined
                ? `El harness no envía los ${outcome.omitted} mensajes más antiguos.`
                : `El harness sustituye los ${outcome.omitted} mensajes de los turnos 1 a ${firstKeptTurn} por el resumen que sigue.`}{' '}
              La trayectoria completa sigue guardada aparte. Esta nota no llega al modelo.
            </p>
          </Wire>
        </li>
      ) : null}
      {rest.map((message, index) => (
        // The list is recomputed as a whole; position is the identity of each message.
        // oxlint-disable-next-line react/no-array-index-key
        <li key={index}>
          <MessageView message={message} />
        </li>
      ))}
    </ol>
  )
}

export function MemoryStrategies() {
  const counter = useTokenCounter()
  const [windowSize, setWindowSize] = useState(2000)
  const [reasoning, setReasoning] = useState(true)
  const [selected, setSelected] = useState<StrategyId>('trim')
  const baseId = useId()

  const reserve = ANSWER_RESERVE + (reasoning ? REASONING_RESERVE : 0)
  const budget = Math.max(0, windowSize - reserve)
  const outcomes = useMemo(
    () =>
      counter ? new Map(strategies.map((strategy) => [strategy.id, runStrategy(strategy.id, counter, budget)])) : null,
    [counter, budget],
  )
  const outcome = outcomes?.get(selected)
  const totalMessages = fullConversation().length

  return (
    <div>
      <div className="grid gap-x-8 gap-y-4 border-b border-rule px-4 py-4 sm:grid-cols-2 sm:px-5">
        <fieldset className="min-w-0">
          <legend className="flex w-full items-baseline justify-between gap-3 text-ui">
            <span>Ventana del modelo</span>
            <span className="font-medium tabular-nums">{formatCount(windowSize)} tokens</span>
          </legend>
          <Slider
            className="mt-3"
            aria-label="Ventana del modelo en tokens"
            min={WINDOW_MIN}
            max={WINDOW_MAX}
            step={100}
            value={[windowSize]}
            onValueChange={([value]) => setWindowSize(value ?? windowSize)}
          />
          <p className="mt-2 text-sm text-ink-muted">
            Diminuta a propósito: con 20 turnos cortos pasa lo mismo que con 200.000 tokens de resultados de
            herramientas.
          </p>
        </fieldset>
        <div className="flex items-start gap-3">
          <Switch id={`${baseId}-reasoning`} checked={reasoning} onCheckedChange={setReasoning} className="mt-0.5" />
          <label htmlFor={`${baseId}-reasoning`} className="min-w-0 cursor-pointer text-ui leading-snug">
            Razonamiento activado
            <span className="block text-sm text-ink-muted">
              Reserva {formatCount(REASONING_RESERVE)} tokens de salida para pensar antes de responder.
            </span>
          </label>
        </div>
        <div className="sm:col-span-2">
          <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-sunken">
            <div className="bg-ink/70" style={{ width: `${(budget / windowSize) * 100}%` }} />
            <div
              className="bg-rule-strong"
              style={{ width: `${(Math.min(ANSWER_RESERVE, windowSize) / windowSize) * 100}%` }}
            />
            {reasoning ? (
              <div className="bg-warn/70" style={{ width: `${(REASONING_RESERVE / windowSize) * 100}%` }} />
            ) : null}
          </div>
          <p className="mt-2 text-sm text-ink-muted tabular-nums" aria-live="polite">
            <span aria-hidden className="mr-1 inline-block size-2.5 rounded-sm bg-ink/70" />
            <span className="font-medium text-ink">{formatCount(budget)} tokens para la entrada</span>,{' '}
            <span aria-hidden className="mr-1 inline-block size-2.5 rounded-sm bg-rule-strong" />
            {formatCount(ANSWER_RESERVE)} para la respuesta
            {reasoning ? (
              <>
                {' y '}
                <span aria-hidden className="mr-1 inline-block size-2.5 rounded-sm bg-warn/70" />
                {formatCount(REASONING_RESERVE)} para el razonamiento
              </>
            ) : null}
            . La ventana cuenta todo lo que entra y todo lo que sale.
          </p>
        </div>
      </div>

      {outcomes && outcome ? (
        <>
          <fieldset className="border-b border-rule px-4 py-4 sm:px-5">
            <legend className="sr-only">Estrategia de memoria</legend>
            <p className="mb-3 text-sm text-ink-muted">
              El cliente dijo en el turno 2 que en casa hay alergia a los frutos secos. En el turno {TURN_COUNT} pide un
              dulce de Navidad. Elige una estrategia para ver qué recibe el modelo.
            </p>
            <RadioGroup
              value={selected}
              onValueChange={(value) => {
                const strategy = strategies.find((candidate) => candidate.id === value)
                if (strategy) {
                  setSelected(strategy.id)
                }
              }}
              className="gap-1.5"
            >
              {strategies.map((strategy) => {
                const result = outcomes.get(strategy.id)
                const id = `${baseId}-${strategy.id}`
                return (
                  <div
                    key={strategy.id}
                    className={cn(
                      'grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-x-3 rounded-md border px-3 py-2.5 transition-colors',
                      selected === strategy.id
                        ? 'border-rule-strong bg-sunken/60'
                        : 'border-rule hover:border-rule-strong',
                    )}
                  >
                    <RadioGroupItem id={id} value={strategy.id} className="mt-1" />
                    <label
                      htmlFor={id}
                      className="grid cursor-pointer gap-x-4 gap-y-0.5 sm:grid-cols-[minmax(0,1fr)_auto]"
                    >
                      <span className="text-ui font-medium">{strategy.name}</span>
                      <span className="sm:row-span-2 sm:pt-0.5">{result ? <Status outcome={result} /> : null}</span>
                      <span className="text-sm leading-snug text-ink-muted tabular-nums">
                        {strategy.how} {result ? describe(strategy.id, result, budget) : null}
                      </span>
                    </label>
                  </div>
                )
              })}
            </RadioGroup>
          </fieldset>

          <div className="border-b border-rule px-4 py-4 sm:px-5">
            <p className="type-label mb-2 text-sm text-ink-muted">Respuesta al turno {TURN_COUNT}</p>
            {outcome.fits ? (
              <>
                <MessageView message={finalAnswer(outcome.messages)} />
                <p className={cn('mt-2 text-ui font-medium', outcome.knowsFact ? 'text-ok' : 'text-fail')}>
                  {outcome.knowsFact
                    ? 'El dato del turno 2 llega al modelo, y la recomendación lo respeta.'
                    : 'Ningún mensaje enviado menciona la alergia, así que el modelo recomienda un turrón de almendra.'}
                </p>
              </>
            ) : (
              <Wire speaker="harness" label="API">
                <p className="text-ui text-warn">
                  {outcome.tokens > windowSize
                    ? 'La entrada sola ya supera la ventana: la petición se rechaza y no hay respuesta.'
                    : 'La entrada cabe, pero no deja sitio a la salida reservada: la respuesta saldría cortada, con finish_reason "length".'}
                </p>
              </Wire>
            )}
          </div>

          <Tabs defaultValue="enviado" className="gap-0">
            <div className="border-b border-rule px-4 py-2 sm:px-5">
              <TabsList>
                <TabsTrigger value="enviado">Lo que recibe el modelo</TabsTrigger>
                <TabsTrigger value="resumenes">Resúmenes</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="enviado" className="px-4 py-4 sm:px-5">
              {outcome.fits ? (
                <ScrollArea className="h-112">
                  <div className="pr-3">
                    <SentMessages outcome={outcome} />
                  </div>
                </ScrollArea>
              ) : (
                <p className="text-ui text-ink-muted">
                  No se envía nada: la petición no cabe. El harness guarda los {totalMessages} mensajes de la
                  trayectoria, pero tiene que elegir otra estrategia o una ventana mayor.
                </p>
              )}
            </TabsContent>
            <TabsContent value="resumenes" className="px-4 py-4 sm:px-5">
              <SummaryChain strategy={selected} steps={outcome.summaries} />
            </TabsContent>
          </Tabs>
        </>
      ) : (
        <p className="px-4 py-6 text-ui text-ink-muted sm:px-5">Cargando el tokenizador…</p>
      )}
    </div>
  )
}
