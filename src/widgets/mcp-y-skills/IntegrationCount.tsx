import { useId, useState } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { formatCount } from '@/lib/tokens'

const HOST_OPTIONS = [1, 3, 5, 8]
const TOOL_OPTIONS = [2, 4, 8, 16]

type Mode = 'sin-protocolo' | 'mcp'

const WIDTH = 320
const HEIGHT = 220
const TOP = 34
const LEFT_X = 44
const RIGHT_X = 276
const HUB_X = 160

function positions(count: number): Array<number> {
  const span = HEIGHT - TOP - 14
  if (count === 1) {
    return [TOP + span / 2]
  }
  return Array.from({ length: count }, (_, index) => TOP + (span * index) / (count - 1))
}

function NumberChoice({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: Array<number>
  value: number
  onChange: (value: number) => void
}) {
  const labelId = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <span id={labelId} className="text-sm text-ink-muted">
        {label}
      </span>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={String(value)}
        onValueChange={(next) => {
          if (next) {
            onChange(Number(next))
          }
        }}
        aria-labelledby={labelId}
      >
        {options.map((option) => (
          <ToggleGroupItem key={option} value={String(option)} className="tabular-nums">
            {option}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}

/** N applications and M tools: N×M custom integrations without a shared protocol, N+M pieces with MCP. */
export function IntegrationCount() {
  const [hosts, setHosts] = useState(3)
  const [tools, setTools] = useState(4)
  const [mode, setMode] = useState<Mode>('sin-protocolo')
  const modeLabelId = useId()
  const custom = hosts * tools
  const shared = hosts + tools
  const left = positions(hosts)
  const right = positions(tools)
  const hubTop = Math.min(...left, ...right) - 6
  const hubBottom = Math.max(...left, ...right) + 6
  const appsSubject = hosts === 1 ? '1 aplicación conectada' : `${hosts} aplicaciones conectadas`
  const eachApp = hosts === 1 ? 'La aplicación, conectada' : `Cada una de las ${hosts} aplicaciones, conectada`
  const description =
    mode === 'mcp'
      ? `${appsSubject} a un protocolo común, al que se conectan ${tools} servidores: ${shared} piezas.`
      : `${eachApp} por separado a cada una de las ${tools} herramientas: ${custom} integraciones.`

  return (
    <div>
      <div className="flex flex-wrap gap-x-8 gap-y-3 border-b border-rule px-4 py-4 sm:px-5">
        <NumberChoice label="Aplicaciones o modelos (N)" options={HOST_OPTIONS} value={hosts} onChange={setHosts} />
        <NumberChoice label="Herramientas o servicios (M)" options={TOOL_OPTIONS} value={tools} onChange={setTools} />
        <div className="flex flex-col gap-1.5">
          <span id={modeLabelId} className="text-sm text-ink-muted">
            Conexión
          </span>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={mode}
            onValueChange={(next) => {
              if (next === 'sin-protocolo' || next === 'mcp') {
                setMode(next)
              }
            }}
            aria-labelledby={modeLabelId}
          >
            <ToggleGroupItem value="sin-protocolo">A medida</ToggleGroupItem>
            <ToggleGroupItem value="mcp">Con MCP</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>

      <div className="grid gap-4 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_14rem] sm:px-5">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={description} className="w-full max-w-md">
          <text x={LEFT_X} y={14} textAnchor="middle" className="fill-ink-muted text-xs">
            Aplicaciones
          </text>
          <text x={RIGHT_X} y={14} textAnchor="middle" className="fill-ink-muted text-xs">
            Herramientas
          </text>
          {mode === 'sin-protocolo'
            ? left.flatMap((y1) =>
                right.map((y2) => (
                  <line
                    key={`${y1}-${y2}`}
                    x1={LEFT_X}
                    y1={y1}
                    x2={RIGHT_X}
                    y2={y2}
                    className="stroke-ink-muted"
                    strokeOpacity={0.45}
                  />
                )),
              )
            : [
                ...left.map((y) => (
                  <line key={`l-${y}`} x1={LEFT_X} y1={y} x2={HUB_X - 8} y2={y} className="stroke-ink-muted" />
                )),
                ...right.map((y) => (
                  <line key={`r-${y}`} x1={HUB_X + 8} y1={y} x2={RIGHT_X} y2={y} className="stroke-ink-muted" />
                )),
              ]}
          {mode === 'mcp' ? (
            <>
              <rect
                x={HUB_X - 8}
                y={hubTop}
                width={16}
                height={hubBottom - hubTop}
                rx={4}
                className="fill-sunken stroke-ink"
              />
              <text x={HUB_X} y={hubTop - 6} textAnchor="middle" className="fill-ink text-xs font-semibold">
                MCP
              </text>
            </>
          ) : null}
          {left.map((y) => (
            <circle key={`a-${y}`} cx={LEFT_X} cy={y} r={5} className="fill-ink" />
          ))}
          {right.map((y) => (
            <circle key={`h-${y}`} cx={RIGHT_X} cy={y} r={5} className="fill-ink" />
          ))}
        </svg>

        <dl className="grid content-start gap-3">
          <div>
            <dt className="text-sm text-ink-muted">Integraciones a medida ({'N\u00a0×\u00a0M'})</dt>
            <dd className="type-heading text-h2 tabular-nums">{formatCount(custom)}</dd>
          </div>
          <div>
            <dt className="text-sm text-ink-muted">
              Con MCP ({'N aplicaciones con soporte de MCP\u00a0+\u00a0M servidores'})
            </dt>
            <dd className="type-heading text-h2 tabular-nums">{formatCount(shared)}</dd>
          </div>
          <div>
            <dt className="text-sm text-ink-muted">Si cambia la API de un servicio, hay que tocar</dt>
            <dd className="text-ui">
              {mode === 'mcp'
                ? '1 servidor, que mantiene quien lo publica (a menudo, la empresa del servicio).'
                : `${formatCount(hosts)} ${hosts === 1 ? 'integración' : 'integraciones'}, una en cada aplicación.`}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  )
}
