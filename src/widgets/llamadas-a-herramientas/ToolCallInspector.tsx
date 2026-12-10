import { CircleCheck, CircleDashed, CircleX } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { CodeLines } from './CodeLines'
import { buildApiCall, callableNames, inspectToolCall, inspectorPresets } from './inspect-tool-call'
import type { InspectionStep } from './inspect-tool-call'
import { shippingTools } from './shipping-call'

const firstPreset = inspectorPresets[0]

function StepIcon({ status }: { status: InspectionStep['status'] }) {
  if (status === 'ok') {
    return <CircleCheck aria-label="Correcto" className="mt-0.5 size-4 text-ok" />
  }
  if (status === 'fail') {
    return <CircleX aria-label="Falla" className="mt-0.5 size-4 text-fail" />
  }
  return <CircleDashed aria-label="No se ejecuta" className="mt-0.5 size-4 text-ink-muted" />
}

export function ToolCallInspector() {
  const [presetId, setPresetId] = useState(firstPreset?.id ?? '')
  const [name, setName] = useState(firstPreset?.name ?? 'cotizar_envio')
  const [argumentsText, setArgumentsText] = useState(firstPreset?.argumentsText ?? '{}')
  const [asObject, setAsObject] = useState(firstPreset?.argumentsAsObject ?? false)
  const baseId = useId()

  const preset = inspectorPresets.find((candidate) => candidate.id === presetId)
  const apiCall = useMemo(() => buildApiCall(name, argumentsText, asObject), [name, argumentsText, asObject])
  const inspection = useMemo(() => (apiCall ? inspectToolCall(apiCall, shippingTools) : null), [apiCall])

  const choosePreset = (id: string) => {
    const next = inspectorPresets.find((candidate) => candidate.id === id)
    if (!next) {
      return
    }
    setPresetId(next.id)
    setName(next.name)
    setArgumentsText(next.argumentsText)
    setAsObject(next.argumentsAsObject)
  }

  return (
    <div>
      <div className="border-b border-rule px-4 py-4 sm:px-5">
        <p id={`${baseId}-presets`} className="text-sm text-ink-muted">
          Salidas del modelo que llegan a un harness real. Elige una, o edita la llamada.
        </p>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={presetId}
          onValueChange={(value) => {
            if (value) {
              choosePreset(value)
            }
          }}
          aria-labelledby={`${baseId}-presets`}
          className="mt-2 flex-wrap"
        >
          {inspectorPresets.map((each) => (
            <ToggleGroupItem key={each.id} value={each.id}>
              {each.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="mt-3 min-h-10 text-ui leading-snug" aria-live="polite">
          {preset ? preset.note : 'Llamada editada a mano.'}
        </p>
      </div>

      <div>
        <section
          aria-labelledby={`${baseId}-api`}
          className="flex min-w-0 flex-col gap-3 border-b border-rule px-4 py-4 sm:px-5"
        >
          <h3 id={`${baseId}-api`} className="type-label text-sm text-ink-muted">
            Lo que entrega la API
          </h3>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <label htmlFor={`${baseId}-name`} className="text-ui">
              Nombre
            </label>
            <Select
              value={name}
              onValueChange={(value) => {
                setName(value)
                setPresetId('')
              }}
            >
              <SelectTrigger id={`${baseId}-name`} className="font-mono">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {callableNames.map((each) => (
                  <SelectItem key={each} value={each} className="font-mono">
                    {each}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-start gap-3">
            <Switch
              id={`${baseId}-object`}
              checked={asObject}
              onCheckedChange={(value) => {
                setAsObject(value)
                setPresetId('')
              }}
              className="mt-0.5"
            />
            <label htmlFor={`${baseId}-object`} className="min-w-0 cursor-pointer text-ui leading-snug">
              arguments llega ya decodificado, como objeto
              <span className="block text-sm text-ink-muted">
                Apagado: llega como texto JSON, como en Chat Completions.
              </span>
            </label>
          </div>
          <div>
            <label htmlFor={`${baseId}-args`} className="text-ui">
              Lo que el modelo escribió en arguments
            </label>
            <Textarea
              id={`${baseId}-args`}
              value={argumentsText}
              onChange={(event) => {
                setArgumentsText(event.target.value)
                setPresetId('')
              }}
              spellCheck={false}
              className="mt-1 bg-surface font-mono dark:bg-surface"
            />
          </div>
          <div>
            <p className="text-ui">La tool call completa</p>
            {apiCall ? (
              <CodeLines body={{ kind: 'json', value: apiCall }} className="mt-1" />
            ) : (
              <p className="mt-1 text-ui text-warn">
                Un motor que entrega arguments como objeto ya lo ha decodificado, así que el texto tiene que ser un
                objeto JSON válido. Apaga el interruptor para ver cómo se trata como texto.
              </p>
            )}
          </div>
        </section>

        <section aria-labelledby={`${baseId}-harness`} className="flex min-w-0 flex-col gap-3 px-4 py-4 sm:px-5">
          <h3 id={`${baseId}-harness`} className="type-label text-sm text-ink-muted">
            Lo que hace el harness
          </h3>
          {inspection ? (
            <>
              <ol className="flex flex-col gap-2.5" aria-live="polite">
                {inspection.steps.map((step) => (
                  <li key={step.title} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2">
                    <StepIcon status={step.status} />
                    <div className="min-w-0">
                      <p className={cn('text-ui font-medium', step.status === 'skipped' && 'text-ink-muted')}>
                        {step.title}
                      </p>
                      {step.lines.map((line) => (
                        <p
                          key={line}
                          className={cn(
                            'text-sm leading-snug break-words',
                            step.status === 'fail' ? 'text-fail' : 'text-ink-muted',
                          )}
                        >
                          {line}
                        </p>
                      ))}
                    </div>
                  </li>
                ))}
              </ol>
              <div className="border-t border-rule pt-3">
                <p className="text-ui">El mensaje que vuelve al modelo</p>
                <CodeLines body={{ kind: 'json', value: inspection.message }} className="mt-1" />
              </div>
            </>
          ) : (
            <p className="text-ui text-ink-muted">Sin una tool call posible no hay nada que ejecutar.</p>
          )}
        </section>
      </div>
    </div>
  )
}
