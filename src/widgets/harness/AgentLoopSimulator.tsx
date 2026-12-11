import { ChevronLeft, ChevronRight, ChevronsRight, RotateCcw } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { RUNAWAY_CAP, correctHarness, simulateSession } from '@/agent/harness'
import type { HarnessConfig, HarnessEvent, RunStatus } from '@/agent/harness'
import type { ChatMessage, ToolSchema } from '@/agent/types'
import { MessageView, Trace, ToolCallView, Wire } from '@/components/trace/Trace'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { formatCount, useTokenCounter } from '@/lib/tokens'
import type { TokenCounter } from '@/lib/tokens'
import { buildShippingSession } from './shipping-session'

type Settings = HarnessConfig & { ratesServiceDown: boolean }

const MAX_STEPS = 6

const defaultSettings: Settings = { ...correctHarness, maxSteps: MAX_STEPS, ratesServiceDown: false }

type ToggleDefinition = {
  key:
    | 'limitSteps'
    | 'validateArguments'
    | 'catchToolErrors'
    | 'appendToolResults'
    | 'keepConversation'
    | 'ratesServiceDown'
  label: string
  detail: string
}

const harnessToggles: Array<ToggleDefinition> = [
  {
    key: 'limitSteps',
    label: `Limitar a ${MAX_STEPS} pasos por turno`,
    detail: 'max_steps: tope de llamadas al modelo.',
  },
  { key: 'validateArguments', label: 'Validar argumentos con JSON Schema', detail: 'Antes de ejecutar nada.' },
  {
    key: 'catchToolErrors',
    label: 'Capturar excepciones de las herramientas',
    detail: 'y devolver el error al modelo como resultado.',
  },
  {
    key: 'appendToolResults',
    label: 'Añadir cada resultado al historial',
    detail: 'como mensaje tool con su tool_call_id.',
  },
  {
    key: 'keepConversation',
    label: 'Conservar la conversación entre turnos',
    detail: 'El modelo no recuerda nada por sí solo.',
  },
]

const environmentToggle: ToggleDefinition = {
  key: 'ratesServiceDown',
  label: 'El servicio de tarifas está caído',
  detail: 'cotizar_envio responde siempre con un error 503.',
}

function toggleValue(settings: Settings, key: ToggleDefinition['key']): boolean {
  return key === 'limitSteps' ? settings.maxSteps !== null : settings[key]
}

function withToggle(settings: Settings, key: ToggleDefinition['key'], value: boolean): Settings {
  if (key === 'limitSteps') {
    return { ...settings, maxSteps: value ? MAX_STEPS : null }
  }
  return { ...settings, [key]: value }
}

const statusText: Record<RunStatus, { text: string; tone: string }> = {
  completed: { text: 'Turno completado', tone: 'text-ok' },
  max_steps: {
    text: `Se alcanzó max_steps (${MAX_STEPS}). El harness termina y devuelve «no completado», y quien llamó al agente no se queda esperando.`,
    tone: 'text-warn',
  },
  runaway: {
    text: `${RUNAWAY_CAP} llamadas al modelo y sigue. Sin max_steps nada detiene el bucle. El simulador lo corta aquí, pero tu harness seguiría gastando tokens.`,
    tone: 'text-fail',
  },
  crashed: {
    text: 'El harness se ha caído. El usuario no recibe respuesta y la trayectoria se pierde.',
    tone: 'text-fail',
  },
  rejected: { text: 'La API ha rechazado la petición. La ejecución termina sin respuesta.', tone: 'text-fail' },
}

function promptTokens(
  counter: TokenCounter | null,
  messages: Array<ChatMessage>,
  tools: Array<ToolSchema>,
): number | null {
  return counter ? counter(JSON.stringify({ messages, tools })) : null
}

function EventRow({ event, tokens }: { event: HarnessEvent; tokens: number | null }): ReactNode {
  switch (event.kind) {
    case 'user':
      return (
        <div className="flex flex-col gap-2">
          {event.resetHistory ? (
            <Wire speaker="harness" label="harness">
              <p className="text-ui text-warn">
                Empieza un historial nuevo, con solo el prompt de sistema y este mensaje.
              </p>
            </Wire>
          ) : null}
          <MessageView message={event.message} />
        </div>
      )
    case 'request':
      return (
        <Wire speaker="harness" label={`harness, paso ${event.step}`}>
          <p className="text-ui text-ink-muted">
            Envía {event.messages.length} mensajes y 2 definiciones de herramientas al modelo
            {tokens === null ? '.' : ` (${formatCount(tokens)} tokens).`}
          </p>
        </Wire>
      )
    case 'api-error':
      return (
        <Wire speaker="harness" label="API">
          <p className="font-mono text-code text-fail">{event.message}</p>
        </Wire>
      )
    case 'response':
      return (
        <Wire speaker="assistant" meta={`finish_reason: ${event.response.finish_reason}`}>
          {event.response.message.content ? (
            <p className="text-ui leading-snug">{event.response.message.content}</p>
          ) : null}
          {event.response.message.tool_calls?.map((call) => (
            <ToolCallView key={call.id} call={call} />
          ))}
        </Wire>
      )
    case 'tool': {
      const { outcome, call } = event
      const name = call.function.name
      if (outcome.kind === 'ok') {
        return (
          <Wire speaker="harness" label={`harness ejecuta ${name}`}>
            <p className="text-ui text-ink-muted">Se ejecuta sin errores y devuelve un resultado.</p>
          </Wire>
        )
      }
      if (outcome.kind === 'uncaught-error') {
        return (
          <Wire speaker="harness" label={`harness ejecuta ${name}`}>
            <p className="font-mono text-code text-fail">Uncaught {outcome.error}</p>
          </Wire>
        )
      }
      const headline =
        outcome.kind === 'invalid'
          ? 'Argumentos rechazados antes de ejecutar.'
          : outcome.kind === 'unknown-tool'
            ? 'La herramienta no existe.'
            : `La herramienta lanza ${outcome.error} y el harness lo captura.`
      return (
        <Wire speaker="harness" label={`harness ejecuta ${name}`}>
          <p className="text-ui text-warn">{headline}</p>
        </Wire>
      )
    }
    case 'append':
      return <MessageView message={event.message} />
    case 'discard':
      return (
        <Wire speaker="harness" label="harness">
          <p className="text-ui text-warn">Descarta el resultado de {event.call.id} sin añadirlo al historial.</p>
        </Wire>
      )
    case 'turn-end': {
      const { text, tone } = statusText[event.status]
      return (
        <p className={cn('border-t border-rule pt-2 text-ui font-medium', tone)}>
          {event.status === 'completed' ? `${text} en ${event.step} ${event.step === 1 ? 'paso' : 'pasos'}.` : text}
        </p>
      )
    }
  }
}

export function AgentLoopSimulator() {
  const [settings, setSettings] = useState<Settings>(defaultSettings)
  const [cursor, setCursor] = useState(1)
  const counter = useTokenCounter()
  const controlsId = useId()

  const session = useMemo(
    () => buildShippingSession({ ratesServiceDown: settings.ratesServiceDown }),
    [settings.ratesServiceDown],
  )
  const schemas = useMemo(() => session.tools.map((tool) => tool.schema), [session])
  const events = useMemo(() => simulateSession(settings, session), [settings, session])
  const shown = events.slice(0, cursor)
  const atEnd = cursor >= events.length

  const requests = shown.filter((event) => event.kind === 'request')
  const lastRequest = requests.at(-1)
  const modelCalls = shown.filter((event) => event.kind === 'response').length
  const toolRuns = shown.filter((event) => event.kind === 'tool').length
  const sentTokens = counter
    ? requests.reduce((sum, request) => sum + (promptTokens(counter, request.messages, schemas) ?? 0), 0)
    : null

  const update = (next: Settings) => {
    setSettings(next)
    setCursor(1)
  }

  return (
    <div>
      <fieldset
        aria-describedby={controlsId}
        className="grid gap-x-8 gap-y-3 border-b border-rule px-4 py-4 sm:grid-cols-2 sm:px-5"
      >
        <legend className="sr-only">Decisiones del harness</legend>
        <p id={controlsId} className="text-sm text-ink-muted sm:col-span-2">
          Los cinco primeros interruptores son decisiones de quien escribe el harness. El último simula un fallo del
          servicio de tarifas. Cambia uno y recorre la traza para ver qué se rompe.
        </p>
        {[...harnessToggles, environmentToggle].map((toggle) => {
          const id = `${controlsId}-${toggle.key}`
          return (
            <div
              key={toggle.key}
              className={cn(
                'flex items-start gap-3',
                toggle === environmentToggle && 'sm:col-span-2 sm:border-t sm:border-rule sm:pt-3',
              )}
            >
              <Switch
                id={id}
                checked={toggleValue(settings, toggle.key)}
                onCheckedChange={(value) => update(withToggle(settings, toggle.key, value))}
                className="mt-0.5"
              />
              <label htmlFor={id} className="min-w-0 cursor-pointer text-ui leading-snug">
                {toggle.label}
                <span className="block text-sm text-ink-muted">{toggle.detail}</span>
              </label>
            </div>
          )
        })}
      </fieldset>

      <Tabs defaultValue="traza" className="gap-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-4 py-2 sm:px-5">
          <TabsList>
            <TabsTrigger value="traza">Traza</TabsTrigger>
            <TabsTrigger value="prompt">
              {lastRequest
                ? `Lo que recibe el modelo (turno ${lastRequest.turn + 1}, paso ${lastRequest.step})`
                : 'Lo que recibe el modelo'}
            </TabsTrigger>
          </TabsList>
          <p className="text-sm text-ink-muted tabular-nums" aria-live="polite">
            {modelCalls} {modelCalls === 1 ? 'llamada' : 'llamadas'} al modelo, {toolRuns}{' '}
            {toolRuns === 1 ? 'herramienta ejecutada' : 'herramientas ejecutadas'}
            {sentTokens === null ? '' : `, ${formatCount(sentTokens)} tokens enviados en total`}
          </p>
        </div>
        <TabsContent value="traza" className="px-4 py-4 sm:px-5">
          <ol className="flex flex-col gap-3" aria-label="Traza de la ejecución">
            {shown.map((event, index) => (
              // The trace is append-only and recomputed from scratch when settings change.
              // oxlint-disable-next-line react/no-array-index-key
              <li key={index}>
                <EventRow
                  event={event}
                  tokens={event.kind === 'request' ? promptTokens(counter, event.messages, schemas) : null}
                />
              </li>
            ))}
          </ol>
        </TabsContent>
        <TabsContent value="prompt" className="px-4 py-4 sm:px-5">
          {lastRequest ? (
            <>
              <p className="mb-3 text-sm text-ink-muted">
                Esto es todo lo que ve el modelo en esta petición, junto con las definiciones de las herramientas.
              </p>
              <Trace messages={lastRequest.messages} />
            </>
          ) : (
            <p className="text-ui text-ink-muted">Avanza un paso para ver la primera petición.</p>
          )}
        </TabsContent>
      </Tabs>

      <div className="flex flex-wrap items-center gap-2 border-t border-rule px-4 py-3 sm:px-5">
        <Button
          variant="outline"
          size="icon"
          aria-label="Evento anterior"
          onClick={() => setCursor((value) => Math.max(1, value - 1))}
          disabled={cursor <= 1}
        >
          <ChevronLeft />
        </Button>
        <Button onClick={() => setCursor((value) => Math.min(events.length, value + 1))} disabled={atEnd}>
          Siguiente
          <ChevronRight data-icon="inline-end" />
        </Button>
        <Button variant="outline" onClick={() => setCursor(events.length)} disabled={atEnd}>
          Hasta el final
          <ChevronsRight data-icon="inline-end" />
        </Button>
        <Button variant="ghost" onClick={() => update(defaultSettings)} className="ml-auto">
          <RotateCcw data-icon="inline-start" />
          Harness correcto
        </Button>
        <span className="w-full text-sm text-ink-muted tabular-nums sm:w-auto">
          Evento {cursor} de {events.length}
        </span>
      </div>
    </div>
  )
}
