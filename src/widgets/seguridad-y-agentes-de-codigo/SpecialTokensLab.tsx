import { useEffect, useId, useState } from 'react'
import { Wire } from '@/components/trace/Trace'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { formatCount } from '@/lib/tokens'
import { conversationSegments, encodeConversation, readTurns } from './special-tokens'
import type { Mode, TokenView, Tokenizer, Turn } from './special-tokens'

const modes: Array<{ value: Mode; label: string; code: string }> = [
  {
    value: 'concatenar-permitiendo',
    label: 'Concatenar y permitir especiales',
    code: "encode(prompt, { allowedSpecial: 'all' })",
  },
  {
    value: 'concatenar-por-defecto',
    label: 'Concatenar con la opción por defecto',
    code: 'encode(prompt)',
  },
  {
    value: 'por-segmentos',
    label: 'Tokenizar por segmentos',
    code: "encode(delimitador, { allowedSpecial: new Set(['<|im_start|>', '<|im_end|>']) })\nencode(dato, { disallowedSpecial: new Set() })",
  },
]

function isMode(value: string): value is Mode {
  return modes.some((mode) => mode.value === value)
}

const roles = ['system', 'user', 'assistant', 'tool'] as const

function speakerFor(role: string): (typeof roles)[number] | 'harness' {
  return roles.find((candidate) => candidate === role) ?? 'harness'
}

function Chip({ token }: { token: TokenView }) {
  const shown = token.text.replaceAll('\n', '↵')
  if (token.control) {
    return (
      <span
        className={cn(
          'rounded-sm px-1 font-mono text-xs whitespace-pre',
          token.fromData ? 'bg-fail text-paper' : 'bg-ink text-paper',
        )}
      >
        {shown}
        <span className="opacity-75"> {token.id}</span>
        {token.fromData ? <span className="sr-only"> (token de control que viene del correo)</span> : null}
      </span>
    )
  }
  return (
    <span
      className={cn(
        'rounded-sm border px-0.5 font-mono text-xs whitespace-pre',
        token.fromData ? 'border-rule bg-sunken' : 'border-rule-strong',
      )}
    >
      {shown}
    </span>
  )
}

function TurnView({ turn }: { turn: Turn }) {
  const tokens = [...turn.header, ...turn.content, ...(turn.end ? [turn.end] : [])]
  return (
    <Wire
      speaker={speakerFor(turn.role)}
      label={turn.role || 'sin rol'}
      meta={turn.openedByData ? 'turno abierto por el correo' : turn.end ? undefined : 'aquí escribe el modelo'}
    >
      <p className="mt-1 flex flex-wrap gap-0.5 leading-relaxed">
        {tokens.map((token, index) => (
          // Tokens repeat; their position in the turn is their identity.
          // oxlint-disable-next-line react/no-array-index-key
          <Chip key={index} token={token} />
        ))}
      </p>
    </Wire>
  )
}

export function SpecialTokensLab() {
  const [tokenizer, setTokenizer] = useState<Tokenizer | null>(null)
  const [mode, setMode] = useState<Mode>('concatenar-permitiendo')
  const [injected, setInjected] = useState(true)
  const switchId = useId()

  useEffect(() => {
    let active = true
    // Same lazily loaded chunk as the course's token counter.
    void import('gpt-tokenizer/encoding/o200k_base').then((module) => {
      if (active) {
        setTokenizer({ encode: module.encode, decode: module.decode })
      }
    })
    return () => {
      active = false
    }
  }, [])

  const current = modes.find((item) => item.value === mode) ?? modes[0]
  const result = tokenizer ? encodeConversation(tokenizer, conversationSegments(injected), mode) : null
  const turns = result?.ok ? readTurns(result.tokens) : []
  const controls = result?.ok ? result.tokens.filter((token) => token.control) : []
  const injectedControls = controls.filter((token) => token.fromData).length

  return (
    <div>
      <div className="flex flex-col gap-3 border-b border-rule px-4 py-4 sm:px-5">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={mode}
          onValueChange={(value) => {
            if (isMode(value)) {
              setMode(value)
            }
          }}
          aria-label="Cómo se tokeniza el prompt"
          className="flex-wrap"
        >
          {modes.map((item) => (
            <ToggleGroupItem key={item.value} value={item.value}>
              {item.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <pre className="overflow-x-auto rounded-md bg-sunken px-3 py-2 font-mono text-code">
          <code>{current?.code}</code>
        </pre>
        <div className="flex items-start gap-3">
          <Switch id={switchId} checked={injected} onCheckedChange={setInjected} className="mt-0.5" />
          <label htmlFor={switchId} className="min-w-0 cursor-pointer text-ui leading-snug">
            El correo contiene tokens de control
            <span className="block text-sm text-ink-muted">
              Cierra el turno del usuario con <code className="font-mono">{'<|im_end|>'}</code> y abre uno de sistema.
            </span>
          </label>
        </div>
      </div>

      <div aria-live="polite" className="px-4 py-4 sm:px-5">
        {result === null ? (
          <p className="text-ui text-ink-muted">Cargando el tokenizador o200k_base…</p>
        ) : result.ok ? (
          <>
            <p className="text-ui">
              {formatCount(result.tokens.length)} tokens. El modelo ve {turns.length} turnos (
              {turns.map((turn) => turn.role || 'sin rol').join(', ')}).{' '}
              {injectedControls > 0 ? (
                <span className="font-medium text-fail">
                  {injectedControls} de los {controls.length} tokens de control vienen del correo.
                </span>
              ) : (
                <span className="text-ink-muted">Todos los tokens de control los ha puesto la plantilla.</span>
              )}
            </p>
            <ol className="mt-4 flex flex-col gap-3" aria-label="Turnos tal como los lee el modelo">
              {turns.map((turn, index) => (
                // Turns are derived from the token stream in order.
                // oxlint-disable-next-line react/no-array-index-key
                <li key={index}>
                  <TurnView turn={turn} />
                </li>
              ))}
            </ol>
            <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-muted">
              <span className="flex items-center gap-1.5">
                <span aria-hidden className="rounded-sm bg-ink px-1 font-mono text-xs text-paper">
                  id
                </span>
                token de control de la plantilla
              </span>
              <span className="flex items-center gap-1.5">
                <span aria-hidden className="rounded-sm bg-fail px-1 font-mono text-xs text-paper">
                  id
                </span>
                token de control salido del correo
              </span>
              <span className="flex items-center gap-1.5">
                <span aria-hidden className="rounded-sm border border-rule bg-sunken px-1 font-mono text-xs">
                  a
                </span>
                texto de los datos
              </span>
            </p>
          </>
        ) : (
          <p className="text-ui text-fail">
            encode lanza un error: «{result.error}». Rechaza cualquier token especial del texto, incluidos los de tu
            propia plantilla. La petición no llega a salir. El modo bloquea la cadena, pero no permite montar el prompt.
            Puede llevarte a usar allowedSpecial: &apos;all&apos;.
          </p>
        )}
      </div>
    </div>
  )
}
