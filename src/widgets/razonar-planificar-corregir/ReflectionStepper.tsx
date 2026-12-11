import { ChevronLeft, ChevronRight, ChevronsRight, CircleCheck, CircleX, RotateCcw } from 'lucide-react'
import { useId, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { ChatMessage, ToolSchema } from '@/agent/types'
import { MessageView, ToolCallView, Wire } from '@/components/trace/Trace'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { formatCount, useTokenCounter } from '@/lib/tokens'
import type { TokenCounter } from '@/lib/tokens'
import { cn } from '@/lib/utils'
import { MAX_ATTEMPTS, buildReflectionRun, describeValue } from './reflection-sessions'
import type { ReflectionEvent, ReflectionMethod } from './reflection-sessions'

const methods: Array<{ id: ReflectionMethod; label: string; detail: string }> = [
  {
    id: 'reflexion',
    label: 'Reflexion',
    detail: `Un Actor escribe parsearPeso, un Evaluator ejecuta 5 tests y, si fallan, Self-Reflection escribe una lección que el siguiente intento recibe en su prompt. Como mucho ${MAX_ATTEMPTS} intentos.`,
  },
  {
    id: 'self-refine',
    label: 'Self-Refine',
    detail:
      'El mismo modelo critica su borrador de respuesta al cliente y lo reescribe hasta que su propia crítica dice STOP. No hay ninguna señal de fuera.',
  },
  {
    id: 'critic',
    label: 'CRITIC',
    detail:
      'El mismo borrador, pero la crítica puede usar herramientas y comprueba los datos con cotizar_envio antes de dar la respuesta por buena.',
  },
]

const endTone: Record<'ok' | 'warn' | 'fail', string> = { ok: 'text-ok', warn: 'text-warn', fail: 'text-fail' }

function isMethod(value: string): value is ReflectionMethod {
  return methods.some((method) => method.id === value)
}

function requestTokens(
  counter: TokenCounter | null,
  messages: Array<ChatMessage>,
  tools: Array<ToolSchema>,
): number | null {
  if (!counter) {
    return null
  }
  return counter(JSON.stringify(tools.length > 0 ? { messages, tools } : { messages }))
}

/** Like Trace, but keeps line breaks so code and lesson lists stay readable. */
function PromptMessages({ messages }: { messages: Array<ChatMessage> }) {
  return (
    <ol className="flex flex-col gap-3">
      {messages.map((message, index) => (
        // A prompt is a fixed list for a given step; position is the identity of each message.
        // oxlint-disable-next-line react/no-array-index-key
        <li key={index}>
          {message.role === 'tool' || (message.role === 'assistant' && message.tool_calls) ? (
            <MessageView message={message} />
          ) : (
            <Wire speaker={message.role}>
              <p
                className={cn(
                  'leading-snug break-words whitespace-pre-wrap',
                  message.role === 'system' ? 'text-sm text-ink-muted' : 'text-ui',
                )}
              >
                {message.content}
              </p>
            </Wire>
          )}
        </li>
      ))}
    </ol>
  )
}

function EventRow({ event, tokens }: { event: ReflectionEvent; tokens: number | null }): ReactNode {
  switch (event.kind) {
    case 'request':
      return (
        <Wire speaker="harness" label={`harness llama al ${event.who}`}>
          <p className="text-ui text-ink-muted">
            Envía {event.messages.length} mensajes
            {event.tools.length > 0 ? ` y ${event.tools.length} definiciones de herramientas` : ''}
            {tokens === null ? '.' : ` (${formatCount(tokens)} tokens).`}
          </p>
        </Wire>
      )
    case 'reply':
      return (
        <Wire speaker="assistant" label={`assistant, ${event.who}`}>
          {event.message.content ? (
            event.format === 'code' ? (
              <pre className="mt-1 overflow-x-auto rounded-md border border-rule bg-sunken/60 px-3 py-2 font-mono text-code">
                <code>{event.message.content}</code>
              </pre>
            ) : (
              <p className="text-ui leading-snug">{event.message.content}</p>
            )
          ) : null}
          {event.message.tool_calls?.map((call) => (
            <ToolCallView key={call.id} call={call} />
          ))}
        </Wire>
      )
    case 'tool':
      return <MessageView message={event.message} />
    case 'tests': {
      const passed = event.results.filter((result) => result.passed).length
      return (
        <Wire speaker="harness" label={`Evaluator, intento ${event.attempt}`}>
          <p className={cn('text-ui font-medium', passed === event.results.length ? 'text-ok' : 'text-fail')}>
            Pasan {passed} de {event.results.length} tests.
          </p>
          <ul className="mt-1.5 flex flex-col gap-1">
            {event.results.map((result) => (
              <li
                key={result.input}
                className="grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-x-2 font-mono text-code"
              >
                {result.passed ? (
                  <CircleCheck aria-label="Pasa" className="mt-1 size-3.5 text-ok" />
                ) : (
                  <CircleX aria-label="Falla" className="mt-1 size-3.5 text-fail" />
                )}
                <span className="break-words">
                  parsearPeso({JSON.stringify(result.input)}) devuelve {describeValue(result.actual)}
                  {result.passed ? '' : `; se esperaba ${describeValue(result.expected)}`}
                </span>
              </li>
            ))}
          </ul>
        </Wire>
      )
    }
    case 'memory':
      return (
        <Wire speaker="harness" label="harness, memoria episódica">
          <p className="text-ui text-ink-muted">
            Guarda la lección {event.count}. El siguiente intento del Actor la recibe en su prompt.
          </p>
        </Wire>
      )
    case 'note':
      return (
        <Wire speaker="harness" label="harness">
          <p className="text-ui text-warn">{event.text}</p>
        </Wire>
      )
    case 'end':
      return <p className={cn('border-t border-rule pt-2 text-ui font-medium', endTone[event.tone])}>{event.text}</p>
  }
}

export function ReflectionStepper() {
  const [method, setMethod] = useState<ReflectionMethod>('reflexion')
  const [keepMemory, setKeepMemory] = useState(true)
  const [cursor, setCursor] = useState(1)
  const counter = useTokenCounter()
  const baseId = useId()
  const nextRef = useRef<HTMLButtonElement>(null)
  const restartRef = useRef<HTMLButtonElement>(null)

  const events = useMemo(() => buildReflectionRun(method, keepMemory), [method, keepMemory])
  const shown = events.slice(0, cursor)
  const atEnd = cursor >= events.length
  const current = methods.find((option) => option.id === method)

  const requests = shown.filter((event) => event.kind === 'request')
  const lastRequest = requests.at(-1)
  const lessons = shown.filter((event) => event.kind === 'memory')
  const sentTokens = counter
    ? requests.reduce((sum, request) => sum + (requestTokens(counter, request.messages, request.tools) ?? 0), 0)
    : null

  // A step button that disables itself would drop keyboard focus, so focus moves to the control that still works.
  const goTo = (target: number) => {
    const next = Math.min(events.length, Math.max(1, target))
    setCursor(next)
    if (next >= events.length) {
      restartRef.current?.focus()
    } else if (next <= 1) {
      nextRef.current?.focus()
    }
  }

  const chooseMethod = (value: string) => {
    if (isMethod(value)) {
      setMethod(value)
      setCursor(1)
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-3 border-b border-rule px-4 py-4 sm:px-5">
        <ToggleGroup
          type="single"
          variant="outline"
          value={method}
          onValueChange={chooseMethod}
          aria-label="Método de reflexión"
          className="flex-wrap"
        >
          {methods.map((option) => (
            <ToggleGroupItem key={option.id} value={option.id}>
              {option.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-sm text-ink-muted">{current?.detail}</p>
        {method === 'reflexion' ? (
          <div className="flex items-start gap-3 border-t border-rule pt-3">
            <Switch
              id={`${baseId}-memory`}
              checked={keepMemory}
              onCheckedChange={(value) => {
                setKeepMemory(value)
                setCursor(1)
              }}
              className="mt-0.5"
            />
            <label htmlFor={`${baseId}-memory`} className="min-w-0 cursor-pointer text-ui leading-snug">
              Guardar cada reflexión en la memoria episódica
              <span className="block text-sm text-ink-muted">
                Apagado, el harness reintenta sin lecciones: un reintento a secas.
              </span>
            </label>
          </div>
        ) : null}
      </div>

      {method === 'reflexion' ? (
        <section aria-label="Memoria episódica" className="border-b border-rule bg-sunken/40 px-4 py-3 sm:px-5">
          <p className="type-label text-sm text-ink-muted">
            Memoria episódica: {lessons.length} {lessons.length === 1 ? 'lección' : 'lecciones'}
          </p>
          {lessons.length === 0 ? (
            <p className="mt-1 text-sm text-ink-muted">
              {keepMemory
                ? 'Vacía. Se llena cuando un intento falla.'
                : 'Desactivada: nada pasa de un intento al siguiente.'}
            </p>
          ) : (
            <ol className="mt-1.5 flex list-decimal flex-col gap-1.5 pl-5 text-ui leading-snug">
              {lessons.map((event) => (
                <li key={event.count}>{event.lesson}</li>
              ))}
            </ol>
          )}
        </section>
      ) : null}

      <Tabs defaultValue="traza" className="gap-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-4 py-2 sm:px-5">
          <TabsList>
            <TabsTrigger value="traza">Traza</TabsTrigger>
            <TabsTrigger value="prompt">Lo que recibe el modelo</TabsTrigger>
          </TabsList>
          <p className="text-sm text-ink-muted tabular-nums" aria-live="polite">
            {requests.length} {requests.length === 1 ? 'llamada' : 'llamadas'} al modelo
            {sentTokens === null ? '' : `, ${formatCount(sentTokens)} tokens enviados`}
          </p>
        </div>
        <TabsContent value="traza" className="px-4 py-4 sm:px-5">
          <ol className="flex flex-col gap-3" aria-label="Traza de la ejecución">
            {shown.map((event, index) => (
              // The run is append-only and rebuilt from scratch when the method or the memory switch changes.
              // oxlint-disable-next-line react/no-array-index-key
              <li key={index}>
                <EventRow
                  event={event}
                  tokens={event.kind === 'request' ? requestTokens(counter, event.messages, event.tools) : null}
                />
              </li>
            ))}
          </ol>
        </TabsContent>
        <TabsContent value="prompt" className="px-4 py-4 sm:px-5">
          {lastRequest ? (
            <>
              <p className="mb-3 text-sm text-ink-muted">
                Última petición: el {lastRequest.who}. Es todo lo que ve. De las llamadas anteriores solo recuerda lo
                que esté aquí.
              </p>
              <PromptMessages messages={lastRequest.messages} />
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
        <Button variant="outline" onClick={() => goTo(events.length)} disabled={atEnd}>
          Hasta el final
          <ChevronsRight data-icon="inline-end" />
        </Button>
        <Button ref={restartRef} variant="ghost" onClick={() => goTo(1)} className="ml-auto">
          <RotateCcw data-icon="inline-start" />
          Volver al principio
        </Button>
        <span className="w-full text-sm text-ink-muted tabular-nums sm:w-auto">
          Evento {cursor} de {events.length}
        </span>
      </div>
    </div>
  )
}
