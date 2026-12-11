import { useId, useState } from 'react'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { formatCount } from '@/lib/tokens'

/** The Agent Skills specification's approximations: metadata per installed Skill, and the recommended upper bound for one body. */
const METADATA_TOKENS = 100
const BODY_TOKENS = 5000

const INSTALLED_OPTIONS = [5, 20, 50, 100]

const BAR_WIDTH = 300

/** Tokens of Skills in every request: progressive disclosure versus loading every body up front. */
export function SkillsBudget() {
  const [installed, setInstalled] = useState(20)
  const [active, setActive] = useState(false)
  const installedLabelId = useId()
  const switchId = useId()

  const progressive = installed * METADATA_TOKENS + (active ? BODY_TOKENS : 0)
  const everything = installed * (METADATA_TOKENS + BODY_TOKENS)
  const bars = [
    { label: 'Con divulgación progresiva', value: progressive },
    { label: 'Si todos los cuerpos estuvieran siempre cargados', value: everything },
  ]
  // Non-breaking spaces keep each product on one line.
  const formula = `${installed}\u00a0×\u00a0${formatCount(METADATA_TOKENS)} de metadatos${
    active ? ` +\u00a0${formatCount(BODY_TOKENS)} del cuerpo activo` : ''
  }, frente a ${installed}\u00a0×\u00a0${formatCount(METADATA_TOKENS + BODY_TOKENS)}`

  return (
    <div>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3 border-b border-rule px-4 py-4 sm:px-5">
        <div className="flex flex-col gap-1.5">
          <span id={installedLabelId} className="text-sm text-ink-muted">
            Skills instaladas
          </span>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={String(installed)}
            onValueChange={(next) => {
              if (next) {
                setInstalled(Number(next))
              }
            }}
            aria-labelledby={installedLabelId}
          >
            {INSTALLED_OPTIONS.map((option) => (
              <ToggleGroupItem key={option} value={String(option)} className="tabular-nums">
                {option}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="flex items-start gap-3">
          <Switch id={switchId} checked={active} onCheckedChange={setActive} className="mt-0.5" />
          <label htmlFor={switchId} className="min-w-0 cursor-pointer text-ui leading-snug">
            Una Skill se activa en este turno
            <span className="block text-sm text-ink-muted">Su cuerpo entra en el contexto.</span>
          </label>
        </div>
      </div>

      <div className="flex flex-col gap-4 px-4 py-4 sm:px-5">
        <dl className="flex flex-col gap-4">
          {bars.map((bar, index) => (
            <div key={bar.label}>
              <dt className="text-sm text-ink-muted">{bar.label}</dt>
              <dd>
                <span className="type-heading text-h3 tabular-nums">unos {formatCount(bar.value)} tokens</span>
                <svg viewBox={`0 0 ${BAR_WIDTH} 14`} aria-hidden className="mt-1 block w-full">
                  <rect x={0} y={0} width={BAR_WIDTH} height={14} rx={3} className="fill-sunken" />
                  <rect
                    x={0}
                    y={0}
                    height={14}
                    width={Math.max(2, (bar.value / everything) * BAR_WIDTH)}
                    rx={3}
                    className={index === 0 ? 'fill-ink' : 'fill-ink-muted'}
                  />
                </svg>
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-ink-muted" aria-live="polite">
          {formula}. Son las cifras aproximadas de la especificación de Agent Skills: unos 100 tokens de metadatos por
          Skill y un cuerpo de menos de 5000, que aquí se cuenta con el máximo.
        </p>
      </div>
    </div>
  )
}
