import { useId, useMemo, useRef, useState } from 'react'
import type { Role, ToolSchema } from '@/agent/types'
import { JsonView } from '@/components/trace/JsonView'
import { roleStyle } from '@/components/trace/roles'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { formatCount, useTokenCounter } from '@/lib/tokens'
import { cn } from '@/lib/utils'
import { countPieceTokens, renderPrompt, splitPrompt } from './render-prompt'
import type { ConversationMessage, PromptPart, ReasoningEffort, TemplateOptions } from './render-prompt'
import { presets, shippingTools } from './shipping-presets'
import type { Preset, PresetId } from './shipping-presets'

const parts: Array<{ id: PromptPart; label: string; role: Role }> = [
  { id: 'system', label: 'Prompt de sistema', role: 'system' },
  { id: 'reasoning-instruction', label: 'Instrucción de esfuerzo', role: 'system' },
  { id: 'tool-definitions', label: 'Herramientas y formato de llamada', role: 'system' },
  { id: 'user', label: 'Turnos user', role: 'user' },
  { id: 'assistant', label: 'Turnos assistant', role: 'assistant' },
  { id: 'reasoning', label: 'Razonamiento entre <think>', role: 'assistant' },
  { id: 'tool-call', label: 'Llamadas a herramientas', role: 'assistant' },
  { id: 'tool-result', label: 'Resultados de herramientas', role: 'tool' },
  { id: 'generation-prompt', label: 'Prompt de generación', role: 'assistant' },
]

const efforts: Array<ReasoningEffort> = ['xhigh', 'medium', 'low']

const strongTint: Record<Role, string> = {
  system: 'bg-wire-system/25',
  user: 'bg-wire-user/25',
  assistant: 'bg-wire-assistant/25',
  tool: 'bg-wire-tool/25',
}

type SwitchKey = 'includeTools' | 'enableThinking' | 'addGenerationPrompt'

const switches: Array<{ key: SwitchKey; label: string; variable: string }> = [
  { key: 'includeTools', label: 'Enviar las herramientas', variable: 'tools' },
  { key: 'enableThinking', label: 'Pensamiento activado', variable: 'enable_thinking' },
  { key: 'addGenerationPrompt', label: 'Añadir el prompt de generación', variable: 'add_generation_prompt' },
]

/**
 * The body of a Chat Completions request to vLLM for Qwen3.8, following the model
 * card: `chat_template_kwargs` reaches the template, and `add_generation_prompt`
 * is a vLLM extra parameter that defaults to true.
 */
type ChatCompletionRequest = {
  model: string
  messages: Array<ConversationMessage>
  tools: Array<ToolSchema> | undefined
  reasoning_effort: ReasoningEffort | undefined
  chat_template_kwargs: { enable_thinking: boolean }
  add_generation_prompt: false | undefined
}

function presetById(id: PresetId): Preset {
  const preset = presets.find((candidate) => candidate.id === id)
  if (!preset) {
    throw new Error(`Falta el ejemplo ${id} en shipping-presets.ts.`)
  }
  return preset
}

function isPresetId(value: string): value is PresetId {
  return presets.some((preset) => preset.id === value)
}

function isEffort(value: string): value is ReasoningEffort {
  return efforts.some((effort) => effort === value)
}

function isPart(value: string): value is PromptPart {
  return parts.some((part) => part.id === value)
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Renders the real Qwen3.8-27B chat template in the browser and shows the exact
 * text the model reads, split by role and part, with approximate token counts.
 */
export function ChatTemplateExplorer() {
  const [presetId, setPresetId] = useState<PresetId>('herramientas')
  const [options, setOptions] = useState<TemplateOptions>({
    includeTools: true,
    enableThinking: true,
    reasoningEffort: 'xhigh',
    addGenerationPrompt: true,
  })
  const [selectedPart, setSelectedPart] = useState<PromptPart | null>(null)
  const counter = useTokenCounter()
  const textRef = useRef<HTMLElement>(null)
  const baseId = useId()

  const preset = presetById(presetId)
  const messages = preset.messages

  const { prompt, pieces, error } = useMemo(() => {
    try {
      const rendered = renderPrompt(messages, shippingTools, options)
      let offset = 0
      const located = splitPrompt(rendered).map((piece) => {
        const start = offset
        offset += piece.text.length
        return { ...piece, start }
      })
      return { prompt: rendered, pieces: located, error: null }
    } catch (renderError) {
      return { prompt: '', pieces: [], error: String(renderError) }
    }
  }, [messages, options])

  const tokensByPart = useMemo(() => {
    const totals = new Map<PromptPart, number>()
    for (const piece of pieces) {
      const tokens = counter ? countPieceTokens(piece, counter) : 0
      totals.set(piece.part, (totals.get(piece.part) ?? 0) + tokens)
    }
    return totals
  }, [pieces, counter])
  const totalTokens = [...tokensByPart.values()].reduce((sum, value) => sum + value, 0)
  const controlCount = pieces.filter((piece) => piece.control).length
  const presentParts = parts.filter((part) => tokensByPart.has(part.id))
  const activePart = selectedPart !== null && tokensByPart.has(selectedPart) ? selectedPart : null

  // JSON.stringify drops undefined fields, so the request shows only what would be sent.
  const request: ChatCompletionRequest = {
    model: 'Qwen/Qwen3.8-27B',
    messages,
    tools: options.includeTools ? shippingTools : undefined,
    reasoning_effort: options.enableThinking ? options.reasoningEffort : undefined,
    chat_template_kwargs: { enable_thinking: options.enableThinking },
    add_generation_prompt: options.addGenerationPrompt ? undefined : false,
  }

  const selectPart = (value: string) => {
    const part = isPart(value) ? value : null
    setSelectedPart(part)
    const container = textRef.current
    const first = part ? container?.querySelector<HTMLElement>(`[data-part="${part}"]`) : null
    if (container && first) {
      container.scrollTo({ top: Math.max(0, first.offsetTop - 16), behavior: reducedMotion() ? 'auto' : 'smooth' })
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-4 border-b border-rule px-4 py-4 sm:px-5">
        <div>
          <p id={`${baseId}-preset`} className="type-label text-sm text-ink-muted">
            Conversación de ejemplo
          </p>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={1}
            value={presetId}
            onValueChange={(value) => {
              if (!isPresetId(value)) {
                return
              }
              setPresetId(value)
              setOptions((current) => ({ ...current, includeTools: presetById(value).withTools }))
            }}
            aria-labelledby={`${baseId}-preset`}
            className="mt-1.5 flex-wrap"
          >
            {presets.map((item) => (
              <ToggleGroupItem key={item.id} value={item.id}>
                {item.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <p className="mt-2 max-w-lesson text-sm text-ink-muted">{preset.hint}</p>
        </div>

        <fieldset className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          <legend className="sr-only">Variables de la plantilla</legend>
          {switches.map((item) => {
            const id = `${baseId}-${item.key}`
            return (
              <div key={item.key} className="flex items-start gap-3">
                <Switch
                  id={id}
                  checked={options[item.key]}
                  onCheckedChange={(value) => setOptions((current) => ({ ...current, [item.key]: value }))}
                  className="mt-0.5"
                />
                <label htmlFor={id} className="min-w-0 cursor-pointer text-ui leading-snug">
                  {item.label}
                  <span className="block font-mono text-xs wrap-anywhere text-ink-muted">{item.variable}</span>
                </label>
              </div>
            )
          })}
          <div>
            <p id={`${baseId}-effort`} className="text-ui leading-snug">
              Esfuerzo de razonamiento
              <span className="block font-mono text-xs text-ink-muted">reasoning_effort</span>
            </p>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              spacing={1}
              value={options.reasoningEffort}
              onValueChange={(value) => {
                if (isEffort(value)) {
                  setOptions((current) => ({ ...current, reasoningEffort: value }))
                }
              }}
              disabled={!options.enableThinking}
              aria-labelledby={`${baseId}-effort`}
              className="mt-1.5"
            >
              {efforts.map((effort) => (
                <ToggleGroupItem key={effort} value={effort} className="font-mono">
                  {effort}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {options.enableThinking ? null : (
              <p className="mt-1 text-sm text-ink-muted">Sin pensamiento, la plantilla ignora el esfuerzo.</p>
            )}
          </div>
        </fieldset>
      </div>

      <Tabs defaultValue="texto" className="gap-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-4 py-2 sm:px-5">
          <TabsList>
            <TabsTrigger value="texto">Lo que lee el modelo</TabsTrigger>
            <TabsTrigger value="peticion">Lo que envías</TabsTrigger>
          </TabsList>
          <p className="text-sm text-ink-muted tabular-nums" aria-live="polite">
            {counter
              ? `≈ ${formatCount(totalTokens)} tokens, ${formatCount(prompt.length)} caracteres`
              : 'Cargando el tokenizador…'}
          </p>
        </div>

        <TabsContent value="texto" className="px-4 py-4 sm:px-5">
          {error ? (
            <p className="font-mono text-code text-fail">{error}</p>
          ) : (
            <>
              <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-ink-muted" aria-label="Leyenda">
                {(['system', 'user', 'assistant', 'tool'] as const).map((role) => (
                  <li key={role} className="flex items-center gap-1.5">
                    <span aria-hidden className={cn('size-3 rounded-sm', strongTint[role])} />
                    <span className={cn('font-mono', roleStyle[role].text)}>{role}</span>
                  </li>
                ))}
                <li className="flex items-center gap-1.5">
                  <span className="rounded-sm bg-ink px-1 font-mono text-xs text-paper">{'<|im_end|>'}</span>
                  <span>token especial: un solo token en Qwen3.8</span>
                </li>
              </ul>
              <section
                ref={textRef}
                tabIndex={0}
                aria-label="Texto exacto que recibe el modelo"
                className="relative mt-3 max-h-96 overflow-y-auto rounded-md border border-rule bg-paper px-3 py-2.5"
              >
                <pre className="font-mono text-code break-words whitespace-pre-wrap">
                  <code>
                    {pieces.map((piece) => (
                      <span
                        key={piece.start}
                        data-part={piece.part}
                        className={cn(
                          piece.control
                            ? 'rounded-sm bg-ink px-0.5 text-paper'
                            : activePart === piece.part
                              ? strongTint[piece.role]
                              : roleStyle[piece.role].tint,
                          activePart !== null && activePart !== piece.part && 'opacity-35',
                        )}
                      >
                        {piece.text}
                      </span>
                    ))}
                  </code>
                </pre>
              </section>

              <div className="mt-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p id={`${baseId}-parts`} className="type-label text-sm text-ink-muted">
                    Partes del prompt: pulsa una para resaltarla
                  </p>
                  <p className="text-sm text-ink-muted tabular-nums">
                    {controlCount} {controlCount === 1 ? 'token especial' : 'tokens especiales'}
                  </p>
                </div>
                <ToggleGroup
                  type="single"
                  value={activePart ?? ''}
                  onValueChange={selectPart}
                  aria-labelledby={`${baseId}-parts`}
                  spacing={1}
                  className="mt-2 grid w-full gap-1 sm:grid-cols-2"
                >
                  {presentParts.map((part) => {
                    const tokens = tokensByPart.get(part.id) ?? 0
                    return (
                      <ToggleGroupItem
                        key={part.id}
                        value={part.id}
                        className="h-auto w-full justify-between gap-3 py-1.5 text-left whitespace-normal"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            aria-hidden
                            className={cn('h-4 w-1 shrink-0 rounded-full', roleStyle[part.role].rail)}
                          />
                          <span>{part.label}</span>
                        </span>
                        <span className="shrink-0 text-ink-muted tabular-nums">
                          {counter ? `${formatCount(tokens)} ${tokens === 1 ? 'token' : 'tokens'}` : '…'}
                        </span>
                      </ToggleGroupItem>
                    )
                  })}
                </ToggleGroup>
                <p className="mt-3 max-w-lesson text-sm text-ink-muted">
                  Recuento aproximado: o200k_base para el texto y un token por cada token especial. El tokenizador de
                  Qwen es otro y da otras cifras. Cada parte incluye sus tokens de inicio y fin de turno.
                </p>
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="peticion" className="px-4 py-4 sm:px-5">
          <p className="mb-3 max-w-lesson text-sm text-ink-muted">
            El cuerpo de la petición a <code className="font-mono">/v1/chat/completions</code> de un motor de inferencia
            compatible con OpenAI, como vLLM. El motor aplica la plantilla a este JSON y el modelo lee el resultado.
          </p>
          <JsonView value={request} className="rounded-md border border-rule bg-paper px-3 py-2.5" />
        </TabsContent>
      </Tabs>
    </div>
  )
}
