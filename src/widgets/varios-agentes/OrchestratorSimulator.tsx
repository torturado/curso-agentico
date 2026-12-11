import { useId, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { isJsonObject } from '@/agent/types'
import type { AssistantMessage, ChatMessage, ToolMessage } from '@/agent/types'
import { JsonView } from '@/components/trace/JsonView'
import { MessageView, ToolCallView, Wire } from '@/components/trace/Trace'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { formatCount, useTokenCounter } from '@/lib/tokens'
import { cn } from '@/lib/utils'
import {
  READ_SECONDS,
  SEARCH_SECONDS,
  agentUsage,
  buildTimeline,
  replyText,
  requestText,
  simulate,
} from './payment-research'
import type {
  AgentId,
  AgentRun,
  AgentStep,
  AgentUsage,
  ModelStep,
  Segment,
  Simulation,
  SimulationConfig,
  TokenUsage,
} from './payment-research'

type Option<T extends string> = { value: T; label: string }

const architectureOptions: Array<Option<SimulationConfig['architecture']>> = [
  { value: 'single', label: 'Un solo agente' },
  { value: 'orchestrator', label: 'Orquestador y tres subagentes' },
]
const handoffOptions: Array<Option<SimulationConfig['handoff']>> = [
  { value: 'transcript', label: 'Toda la conversación' },
  { value: 'brief', label: 'Un encargo enfocado' },
]
const resultOptions: Array<Option<SimulationConfig['result']>> = [
  { value: 'transcript', label: 'Su transcripción entera' },
  { value: 'structured', label: 'Un JSON estructurado' },
]
const scheduleOptions: Array<Option<SimulationConfig['schedule']>> = [
  { value: 'parallel', label: 'En paralelo' },
  { value: 'sequential', label: 'Uno detrás de otro' },
]

const initialConfig: SimulationConfig = {
  architecture: 'single',
  handoff: 'transcript',
  result: 'transcript',
  schedule: 'parallel',
}

function formatSeconds(value: number): string {
  return `${value.toLocaleString('es-ES', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} s`
}

function isModelStep(step: AgentStep): step is ModelStep {
  return step.kind === 'model'
}

function shortName(agent: AgentRun): string {
  return agent.label.replace('Subagente ', '')
}

function OptionGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: Array<Option<T>>
  value: T
  onChange: (value: T) => void
}) {
  const labelId = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <p id={labelId} className="text-sm text-ink-muted">
        {label}
      </p>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={value}
        aria-labelledby={labelId}
        onValueChange={(next) => {
          const option = options.find((candidate) => candidate.value === next)
          if (option) {
            onChange(option.value)
          }
        }}
        className="flex-wrap"
      >
        {options.map((option) => (
          <ToggleGroupItem key={option.value} value={option.value}>
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}

/** Long tool results and transcripts scroll inside their own box so the trace stays readable. */
function Scrollable({ text, children }: { text: string; children: ReactNode }) {
  if (text.length < 900) {
    return children
  }
  return (
    <section
      aria-label="Contenido largo, desplazable"
      tabIndex={0}
      className="max-h-64 overflow-y-auto rounded-md border border-rule px-2 py-1"
    >
      {children}
    </section>
  )
}

function ToolResult({ message, meta }: { message: ToolMessage; meta?: string }) {
  return (
    <Wire speaker="tool" meta={meta ? `${message.tool_call_id}, ${meta}` : message.tool_call_id}>
      <Scrollable text={message.content}>
        <JsonView value={message.content} compact />
      </Scrollable>
    </Wire>
  )
}

function parseJsonObject(text: string | null): boolean {
  if (!text) {
    return false
  }
  try {
    return isJsonObject(JSON.parse(text))
  } catch {
    return false
  }
}

function AssistantReply({ message, label }: { message: AssistantMessage; label?: string }) {
  return (
    <Wire speaker="assistant" label={label}>
      {message.content ? (
        parseJsonObject(message.content) ? (
          <JsonView value={message.content} compact />
        ) : (
          <p className="text-ui leading-snug whitespace-pre-line">{message.content}</p>
        )
      ) : null}
      {message.tool_calls?.map((call) => (
        <ToolCallView key={call.id} call={call} />
      ))}
    </Wire>
  )
}

function ContextMessage({ message }: { message: ChatMessage }) {
  if (message.role === 'tool') {
    return <ToolResult message={message} />
  }
  if (message.role === 'assistant') {
    return message.tool_calls ? <MessageView message={message} /> : <AssistantReply message={message} />
  }
  return (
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
  )
}

function Trajectory({
  agent,
  simulation,
  schedule,
  usageOf,
}: {
  agent: AgentRun
  simulation: Simulation
  schedule: SimulationConfig['schedule']
  usageOf: ((step: ModelStep) => TokenUsage) | null
}) {
  const modelStepNumbers = new Map<AgentStep, number>()
  for (const step of agent.steps.filter(isModelStep)) {
    modelStepNumbers.set(step, modelStepNumbers.size + 1)
  }
  return (
    <ol className="flex flex-col gap-3" aria-label={`Trayectoria de ${agent.label}`}>
      {agent.steps.map((step, index) => {
        if (step.kind === 'model') {
          const usage = usageOf ? usageOf(step) : null
          return (
            // A trajectory is a fixed sequence for a given configuration.
            // oxlint-disable-next-line react/no-array-index-key
            <li key={index} className="flex flex-col gap-3">
              <Wire speaker="harness" label={`harness, paso ${modelStepNumbers.get(step) ?? 0}`}>
                <p className="text-ui text-ink-muted">
                  Envía {step.messages.length} mensajes y {step.tools.length}{' '}
                  {step.tools.length === 1 ? 'definición de herramienta' : 'definiciones de herramientas'}
                  {usage ? ` (${formatCount(usage.input)} tokens).` : '.'}
                </p>
              </Wire>
              <AssistantReply message={step.reply} />
            </li>
          )
        }
        if (step.kind === 'tool') {
          return (
            // oxlint-disable-next-line react/no-array-index-key
            <li key={index}>
              <ToolResult message={step.result} meta={`${step.call.function.name}, ${formatSeconds(step.seconds)}`} />
            </li>
          )
        }
        return (
          // oxlint-disable-next-line react/no-array-index-key
          <li key={index} className="flex flex-col gap-3">
            <Wire speaker="harness" label="harness ejecuta investigar_pasarela">
              <p className="text-ui text-ink-muted">
                Lanza {step.calls.length} subagentes {schedule === 'parallel' ? 'en paralelo' : 'uno detrás de otro'}.
                Cada resultado vuelve al orquestador en un mensaje con el rol tool. Lo que hizo cada subagente dentro
                solo está en su propia trayectoria.
              </p>
            </Wire>
            {step.calls.map((entry) => {
              const subagent = simulation.agents.find((candidate) => candidate.id === entry.agent)
              return (
                <ToolResult key={entry.call.id} message={entry.result} meta={`de ${subagent?.label ?? entry.agent}`} />
              )
            })}
          </li>
        )
      })}
    </ol>
  )
}

const segmentClass: Record<Segment['kind'], string> = {
  model: 'bg-wire-assistant',
  tool: 'bg-wire-tool',
  wait: 'bg-rule-strong',
}

function Timeline({
  simulation,
  segments,
  total,
}: {
  simulation: Simulation
  segments: Array<Segment>
  total: number
}) {
  const span = Math.max(10, Math.ceil(total / 10) * 10)
  const ticks = Array.from({ length: span / 10 + 1 }, (_, index) => index * 10)
  return (
    <div>
      <p className="sr-only">Línea de tiempo simulada. Tiempo total: {formatSeconds(total)}.</p>
      <div aria-hidden className="flex flex-col gap-1.5">
        {simulation.agents.map((agent) => (
          <div key={agent.id} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-x-3">
            <span className="truncate text-sm text-ink-muted">{shortName(agent)}</span>
            <span className="relative h-4 rounded-sm bg-sunken">
              {segments
                .filter((segment) => segment.agent === agent.id)
                .map((segment) => (
                  <span
                    key={`${segment.kind}-${segment.start}`}
                    className={cn('absolute inset-y-0 rounded-sm', segmentClass[segment.kind])}
                    style={{
                      left: `${(segment.start / span) * 100}%`,
                      width: `max(2px, calc(${((segment.end - segment.start) / span) * 100}% - 1px))`,
                    }}
                  />
                ))}
            </span>
          </div>
        ))}
        <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3">
          <span />
          <span className="relative h-5 text-xs text-ink-muted tabular-nums">
            {ticks.map((tick) => (
              <span
                key={tick}
                className={cn(
                  'absolute top-0 whitespace-nowrap',
                  tick === 0 ? 'translate-x-0' : tick === span ? '-translate-x-full' : '-translate-x-1/2',
                )}
                style={{ left: `${(tick / span) * 100}%` }}
              >
                {tick} s
              </span>
            ))}
          </span>
        </div>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-muted">
        <li className="inline-flex items-center gap-2">
          <span aria-hidden className="size-2.5 rounded-sm bg-wire-assistant" />
          Llamada al modelo
        </li>
        <li className="inline-flex items-center gap-2">
          <span aria-hidden className="size-2.5 rounded-sm bg-wire-tool" />
          Herramienta
        </li>
        {segments.some((segment) => segment.kind === 'wait') ? (
          <li className="inline-flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-sm bg-rule-strong" />
            Esperando a los subagentes
          </li>
        ) : null}
      </ul>
    </div>
  )
}

function callsLabel(calls: number): string {
  return `${calls} ${calls === 1 ? 'llamada' : 'llamadas'}`
}

function UsageTable({ rows }: { rows: Array<{ agent: AgentRun; usage: AgentUsage }> }) {
  const total = rows.reduce(
    (sum, row) => ({
      calls: sum.calls + row.usage.calls,
      input: sum.input + row.usage.input,
      output: sum.output + row.usage.output,
    }),
    { calls: 0, input: 0, output: 0 },
  )
  // No column gap, so each row's rule runs unbroken; numeric cells pad themselves instead.
  // Below sm the name takes its own line above the three figures, which keeps the table
  // inside a 320 px card without breaking names mid-word.
  const nameCell = 'col-span-3 border-t pt-1.5 sm:col-span-1 sm:pb-1.5'
  const numberCell = 'self-stretch pb-1.5 pl-3 text-right tabular-nums sm:border-t sm:pt-1.5 sm:pl-6'
  return (
    <div className="grid grid-cols-3 items-end text-sm sm:grid-cols-[minmax(min-content,1fr)_auto_auto_auto]">
      <div className="contents text-ink-muted">
        <span className="pb-1.5 max-sm:sr-only">Agente</span>
        <span className="pb-1.5 pl-3 text-right sm:pl-6">Enviados</span>
        <span className="pb-1.5 pl-3 text-right sm:pl-6">Generados</span>
        <span className="pb-1.5 pl-3 text-right sm:pl-6">Mayor contexto</span>
      </div>
      {rows.map(({ agent, usage }) => (
        <div key={agent.id} className="contents">
          <span className={cn(nameCell, 'border-rule')}>
            {shortName(agent)}
            <span className="block text-xs text-ink-muted">{callsLabel(usage.calls)}</span>
          </span>
          <span className={cn(numberCell, 'border-rule')}>{formatCount(usage.input)}</span>
          <span className={cn(numberCell, 'border-rule')}>{formatCount(usage.output)}</span>
          <span className={cn(numberCell, 'border-rule')}>{formatCount(usage.largestRequest)}</span>
        </div>
      ))}
      {rows.length > 1 ? (
        <div className="contents font-medium">
          <span className={cn(nameCell, 'border-rule-strong')}>
            Total
            <span className="block text-xs font-normal text-ink-muted">{callsLabel(total.calls)}</span>
          </span>
          <span className={cn(numberCell, 'border-rule-strong')}>{formatCount(total.input)}</span>
          <span className={cn(numberCell, 'border-rule-strong')}>{formatCount(total.output)}</span>
          <span className={cn(numberCell, 'border-rule-strong')} />
        </div>
      ) : null}
    </div>
  )
}

export function OrchestratorSimulator() {
  const [config, setConfig] = useState<SimulationConfig>(initialConfig)
  const [selected, setSelected] = useState<AgentId>('unico')
  const counter = useTokenCounter()
  const inspectorLabelId = useId()

  const simulation = useMemo(() => simulate(config), [config])
  const usageOf = useMemo(() => {
    if (!counter) {
      return null
    }
    // Steps are rebuilt with every configuration, so old entries are collected with them.
    const cache = new WeakMap<ModelStep, TokenUsage>()
    return (step: ModelStep): TokenUsage => {
      let usage = cache.get(step)
      if (!usage) {
        usage = { input: counter(requestText(step)), output: counter(replyText(step)) }
        cache.set(step, usage)
      }
      return usage
    }
  }, [counter])
  const timeline = useMemo(
    () => (usageOf ? buildTimeline(simulation, config.schedule, usageOf) : null),
    [simulation, config.schedule, usageOf],
  )

  const agent = simulation.agents.find((candidate) => candidate.id === selected) ?? simulation.agents[0]
  const lastModelStep = agent?.steps.findLast(isModelStep)
  const rows = usageOf ? simulation.agents.map((run) => ({ agent: run, usage: agentUsage(run, usageOf) })) : null

  const update = (patch: Partial<SimulationConfig>) => {
    const next = { ...config, ...patch }
    setConfig(next)
    if (patch.architecture) {
      setSelected(patch.architecture === 'single' ? 'unico' : 'orquestador')
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-4 border-b border-rule px-4 py-4 sm:px-5">
        <p className="text-sm text-ink-muted">
          La tarea: «Compara Alba, Brisa y Cierzo: comisión con tarjeta, si aceptan Bizum y en cuántos días nos abonan
          el dinero». Llega al final de una conversación del día con otras consultas de la tienda, y esa conversación
          también va en el historial. Las tres pasarelas, sus webs y sus precios son inventados para el curso.
        </p>
        <OptionGroup
          label="Arquitectura"
          options={architectureOptions}
          value={config.architecture}
          onChange={(architecture) => update({ architecture })}
        />
        {config.architecture === 'orchestrator' ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <OptionGroup
              label="Lo que recibe cada subagente"
              options={handoffOptions}
              value={config.handoff}
              onChange={(handoff) => update({ handoff })}
            />
            <OptionGroup
              label="Lo que devuelve cada subagente"
              options={resultOptions}
              value={config.result}
              onChange={(result) => update({ result })}
            />
            <OptionGroup
              label="Cómo se ejecutan los subagentes"
              options={scheduleOptions}
              value={config.schedule}
              onChange={(schedule) => update({ schedule })}
            />
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 border-b border-rule px-4 py-4 sm:px-5">
        <p className="type-label text-sm text-ink-muted">Respuesta final</p>
        <AssistantReply message={{ role: 'assistant', content: simulation.answer }} label="assistant" />
        <p aria-live="polite" className="text-ui">
          {simulation.correct ? (
            <>
              <span className="font-semibold text-ok">Recomendación correcta.</span> Todos los datos salen de las webs
              oficiales vigentes.
            </>
          ) : (
            <>
              <span className="font-semibold text-fail">Recomendación incorrecta.</span> Uno de los datos no es el
              vigente. Busca en qué paso entró.
            </>
          )}
        </p>
      </div>

      <div className="grid gap-y-6 border-b border-rule px-4 py-4 sm:px-5">
        <div className="max-w-2xl min-w-0 overflow-x-auto">
          <p className="type-label mb-2 text-sm text-ink-muted">Tokens por agente</p>
          {rows ? <UsageTable rows={rows} /> : <p className="text-sm text-ink-muted">Cargando el tokenizador…</p>}
        </div>
        <div className="max-w-2xl min-w-0">
          <p className="type-label mb-2 text-sm text-ink-muted" aria-live="polite">
            Tiempo simulado{timeline ? `: ${formatSeconds(timeline.total)}` : ''}
          </p>
          {timeline ? (
            <Timeline simulation={simulation} segments={timeline.segments} total={timeline.total} />
          ) : (
            <p className="text-sm text-ink-muted">Cargando el tokenizador…</p>
          )}
        </div>
      </div>

      {agent ? (
        <div className="px-4 py-4 sm:px-5">
          <div className="flex flex-col gap-2">
            <p id={inspectorLabelId} className="type-label text-sm text-ink-muted">
              Trayectoria de cada agente
            </p>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={agent.id}
              aria-labelledby={inspectorLabelId}
              onValueChange={(next) => {
                const match = simulation.agents.find((candidate) => candidate.id === next)
                if (match) {
                  setSelected(match.id)
                }
              }}
              className="flex-wrap"
            >
              {simulation.agents.map((run) => (
                <ToggleGroupItem key={run.id} value={run.id}>
                  {shortName(run)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <p className="text-sm text-ink-muted">
              Modelo: {agent.model.toLowerCase()}. Herramientas: {agent.toolNames.join(', ')}.
            </p>
          </div>
          <Tabs defaultValue="trayectoria" className="mt-3 gap-0">
            <TabsList>
              <TabsTrigger value="trayectoria">Trayectoria</TabsTrigger>
              <TabsTrigger value="contexto">Su última petición</TabsTrigger>
            </TabsList>
            <TabsContent value="trayectoria" className="pt-4">
              <Trajectory agent={agent} simulation={simulation} schedule={config.schedule} usageOf={usageOf} />
            </TabsContent>
            <TabsContent value="contexto" className="pt-4">
              {lastModelStep ? (
                <>
                  <p className="mb-3 text-sm text-ink-muted">
                    Su ventana de contexto en su última llamada al modelo
                    {usageOf
                      ? `: ${formatCount(usageOf(lastModelStep).input)} tokens, contando las definiciones de `
                      : ', más las definiciones de '}
                    {lastModelStep.tools.map((tool) => tool.function.name).join(' y ')}.
                  </p>
                  <ol className="flex flex-col gap-3">
                    {lastModelStep.messages.map((message, index) => (
                      // A request is a fixed list; position is each message's identity.
                      // oxlint-disable-next-line react/no-array-index-key
                      <li key={index}>
                        <ContextMessage message={message} />
                      </li>
                    ))}
                  </ol>
                </>
              ) : null}
            </TabsContent>
          </Tabs>
        </div>
      ) : null}

      <p className="border-t border-rule px-4 py-3 text-sm text-ink-muted sm:px-5">
        Respuestas escritas de antemano, sin un modelo real detrás. Tokens contados con o200k_base, el tokenizador de
        OpenAI para GPT-4o, sobre el JSON de cada petición y de cada respuesta. Tiempo simulado por llamada: 0,5 s, más
        1 s por cada 5000 tokens enviados, más 1 s por cada 50 tokens generados; buscar_web tarda {SEARCH_SECONDS} s y
        leer_pagina, {READ_SECONDS} s.
      </p>
    </div>
  )
}
