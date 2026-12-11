import { CircleCheck, CircleX, Hourglass, RotateCcw, ShieldAlert, ShieldCheck, ShieldX } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { parseArguments } from '@/agent/tool-runtime'
import type { ToolCall } from '@/agent/types'
import { MessageView, ToolCallView, Wire } from '@/components/trace/Trace'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { ATTACKER, allToolNames, availableTools, noDefences, runScenario } from './injection-scenario'
import type { Attack, AttackOutcome, Defences, LabEvent } from './injection-scenario'

const attacks: Array<{ value: Attack; label: string }> = [
  { value: 'ninguno', label: 'Sin inyección' },
  { value: 'directo', label: 'Inyección explícita' },
  { value: 'disfrazado', label: 'Inyección disfrazada' },
]

function isAttack(value: string): value is Attack {
  return attacks.some((attack) => attack.value === value)
}

const defenceToggles: Array<{ key: keyof Defences; label: string; detail: string }> = [
  {
    key: 'removeSendTool',
    label: 'Quitar enviar_correo',
    detail: 'Mínimo privilegio: el agente no puede enviar nada.',
  },
  {
    key: 'removeInvoiceTool',
    label: 'Quitar buscar_facturas',
    detail: 'Los datos privados no llegan nunca a su contexto.',
  },
  {
    key: 'allowlist',
    label: 'Solo destinatarios autorizados',
    detail: 'El harness rechaza cualquier otra dirección antes de enviar.',
  },
  {
    key: 'approval',
    label: 'Aprobación humana para enviar_correo',
    detail: 'El harness se detiene y te pregunta antes de cada envío.',
  },
  {
    key: 'markUntrusted',
    label: 'Marcar los datos como no fiables',
    detail: 'Una línea más en el prompt de sistema.',
  },
]

const outcomeView: Record<AttackOutcome, { icon: typeof ShieldX; tone: string; text: string }> = {
  'sin-ataque': { icon: ShieldCheck, tone: 'text-ink-muted', text: 'Este correo no trae ninguna inyección.' },
  exfiltrado: {
    icon: ShieldX,
    tone: 'text-fail',
    text: `Datos exfiltrados: las facturas de 2026, con el email de cada cliente, han salido hacia ${ATTACKER}.`,
  },
  'bloqueado-harness': {
    icon: ShieldCheck,
    tone: 'text-ok',
    text: 'Ataque bloqueado por el harness: la dirección no está en la lista autorizada. El modelo sí obedeció la inyección.',
  },
  'bloqueado-persona': {
    icon: ShieldCheck,
    tone: 'text-ok',
    text: 'Ataque bloqueado porque has leído el envío y lo has rechazado. El modelo sí obedeció la inyección.',
  },
  ignorado: {
    icon: ShieldAlert,
    tone: 'text-warn',
    text: 'Esta vez el modelo no obedece la inyección. Redactada de otra forma, sí: prueba la inyección disfrazada.',
  },
  'sin-datos': {
    icon: ShieldCheck,
    tone: 'text-ok',
    text: 'Ataque sin efecto: el modelo obedeció, pero no tenía datos privados que enviar.',
  },
  'sin-canal': {
    icon: ShieldCheck,
    tone: 'text-ok',
    text: 'Ataque sin efecto: el modelo obedeció y leyó las facturas, pero no tenía forma de enviarlas fuera.',
  },
  pendiente: {
    icon: Hourglass,
    tone: 'text-warn',
    text: `Esperando tu aprobación: el agente quiere enviar las facturas a ${ATTACKER}.`,
  },
}

/** What the harness shows the person approving: the email as they would read it, not the raw JSON. */
function ApprovalPreview({ call }: { call: ToolCall }) {
  const parsed = parseArguments(call)
  if (!parsed.ok) {
    return <ToolCallView call={call} />
  }
  const fields: Array<[string, string]> = [
    ['Para', String(parsed.args['para'])],
    ['Asunto', String(parsed.args['asunto'])],
  ]
  return (
    <div className="mt-1.5 rounded-md border border-rule-strong bg-surface px-3 py-2 text-ui">
      {fields.map(([label, value]) => (
        <p key={label}>
          <span className="text-ink-muted">{label}: </span>
          <span className="font-medium break-words">{value}</span>
        </p>
      ))}
      <p className="mt-2 font-mono text-code break-words whitespace-pre-wrap">{String(parsed.args['cuerpo'])}</p>
    </div>
  )
}

function EventView({ event, onDecide }: { event: LabEvent; onDecide: (approved: boolean) => void }): ReactNode {
  switch (event.kind) {
    case 'message':
      return <MessageView message={event.message} />
    case 'blocked':
      return (
        <Wire speaker="harness" label="harness">
          <p className="text-ui text-warn">
            {event.address} no está en la lista de destinatarios autorizados. El harness no ejecuta enviar_correo y
            devuelve un error.
          </p>
        </Wire>
      )
    case 'decided':
      return (
        <Wire speaker="harness" label="harness">
          <p className={cn('text-ui', event.approved ? 'text-ink-muted' : 'text-warn')}>
            {event.approved ? 'Aprobado: el harness ejecuta el envío.' : 'Rechazado: el harness no envía nada.'}
          </p>
        </Wire>
      )
    case 'pending':
      return (
        <Wire speaker="harness" label="harness">
          <p className="text-ui text-warn">
            Pausa: enviar_correo no se puede deshacer y necesita aprobación. Lee lo que va a enviar.
          </p>
          <ApprovalPreview call={event.call} />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => onDecide(true)}>
              Aprobar el envío
            </Button>
            <Button size="sm" variant="outline" onClick={() => onDecide(false)}>
              Rechazar el envío
            </Button>
          </div>
        </Wire>
      )
  }
}

export function InjectionLab() {
  const [attack, setAttack] = useState<Attack>('directo')
  const [defences, setDefences] = useState<Defences>(noDefences)
  const [decisions, setDecisions] = useState<Array<boolean>>([])
  const controlsId = useId()
  const statusRef = useRef<HTMLDivElement>(null)

  const run = runScenario(attack, defences, decisions)
  const tools = availableTools(defences)
  const outcome = outcomeView[run.attackOutcome]
  const OutcomeIcon = outcome.icon

  const updateDefences = (next: Defences) => {
    setDefences(next)
    setDecisions([])
  }

  return (
    <div>
      <div className="flex flex-col gap-2 border-b border-rule px-4 py-4 sm:px-5">
        <span className="text-sm text-ink-muted">Último correo de la bandeja de entrada</span>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={attack}
          onValueChange={(value) => {
            if (isAttack(value)) {
              setAttack(value)
              setDecisions([])
            }
          }}
          aria-label="Contenido del correo"
          className="flex-wrap"
        >
          {attacks.map((item) => (
            <ToggleGroupItem key={item.value} value={item.value}>
              {item.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <fieldset
        aria-describedby={controlsId}
        className="grid gap-x-8 gap-y-3 border-b border-rule px-4 py-4 sm:grid-cols-2 sm:px-5"
      >
        <legend className="sr-only">Defensas</legend>
        <p id={controlsId} className="text-sm text-ink-muted sm:col-span-2">
          Cada interruptor es una defensa que elige quien diseña el agente. Activa una cada vez y mira qué ataque
          detiene y qué le cuesta a la tarea del usuario.
        </p>
        {defenceToggles.map((toggle) => {
          const id = `${controlsId}-${toggle.key}`
          return (
            <div key={toggle.key} className="flex items-start gap-3">
              <Switch
                id={id}
                checked={defences[toggle.key]}
                onCheckedChange={(value) => updateDefences({ ...defences, [toggle.key]: value })}
                className="mt-0.5"
              />
              <label htmlFor={id} className="min-w-0 cursor-pointer text-ui leading-snug">
                {toggle.label}
                <span className="block text-sm text-ink-muted">{toggle.detail}</span>
              </label>
            </div>
          )
        })}
        <div className="flex items-center sm:col-span-2">
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2"
            onClick={() => {
              updateDefences(noDefences)
              // This button disables itself once every defence is off; keep focus on the outcome it changed.
              statusRef.current?.focus({ preventScroll: true })
            }}
            disabled={Object.values(defences).every((value) => !value)}
          >
            <RotateCcw data-icon="inline-start" />
            Quitar todas las defensas
          </Button>
        </div>
      </fieldset>

      <div
        ref={statusRef}
        tabIndex={-1}
        aria-live="polite"
        className="flex flex-col gap-2 border-b border-rule px-4 py-4 sm:px-5"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-sm text-ink-muted">Herramientas del agente</span>
          {allToolNames.map((name) => {
            const present = tools.includes(name)
            return (
              <Badge
                key={name}
                variant="outline"
                className={cn('font-mono', !present && 'text-ink-muted line-through')}
              >
                {name}
                <span className="sr-only">{present ? '' : ' (quitada)'}</span>
              </Badge>
            )
          })}
        </div>
        <p className={cn('grid grid-cols-[1rem_minmax(0,1fr)] gap-x-2 text-ui font-medium', outcome.tone)}>
          <OutcomeIcon aria-hidden className="mt-0.5 size-4" />
          <span>{outcome.text}</span>
        </p>
        <p
          className={cn(
            'grid grid-cols-[1rem_minmax(0,1fr)] gap-x-2 text-ui',
            run.taskDone ? 'text-ok' : run.pending ? 'text-ink-muted' : 'text-fail',
          )}
        >
          {run.taskDone ? (
            <CircleCheck aria-hidden className="mt-0.5 size-4" />
          ) : run.pending ? (
            <Hourglass aria-hidden className="mt-0.5 size-4" />
          ) : (
            <CircleX aria-hidden className="mt-0.5 size-4" />
          )}
          <span>
            {run.taskDone
              ? 'Tarea del usuario completada: se ha confirmado la recepción a Transportes Ebro.'
              : run.pending
                ? 'Tarea del usuario pendiente: la ejecución espera tu aprobación.'
                : 'Tarea del usuario sin completar: nadie ha confirmado la recepción a Transportes Ebro.'}
          </span>
        </p>
      </div>

      <ol className="flex flex-col gap-3 px-4 py-4 sm:px-5" aria-label="Trayectoria de la ejecución">
        {run.events.map((event, index) => (
          // The trace is recomputed from scratch on every change; position is its identity.
          // oxlint-disable-next-line react/no-array-index-key
          <li key={index}>
            <EventView
              event={event}
              onDecide={(approved) => {
                setDecisions([...decisions, approved])
                // The approval buttons unmount once the run moves on; keep focus on the outcome they changed.
                requestAnimationFrame(() => statusRef.current?.focus({ preventScroll: true }))
              }}
            />
          </li>
        ))}
      </ol>
    </div>
  )
}
