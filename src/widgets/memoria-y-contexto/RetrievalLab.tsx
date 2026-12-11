import { CircleCheck } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import type { UserMessage } from '@/agent/types'
import { MessageView } from '@/components/trace/Trace'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Slider } from '@/components/ui/slider'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { formatCount, useTokenCounter } from '@/lib/tokens'
import { cn } from '@/lib/utils'
import { buildIndex, policyDocuments, retrievalQueries, retrieve } from './retrieval'
import type { Method, RetrievalSettings, ScoredDocument } from './retrieval'

const methods: Array<{ id: Method; label: string; summary: string }> = [
  {
    id: 'top-k',
    label: 'Top-k fijo',
    summary: 'Los k documentos más parecidos a la pregunta, aunque sean poco relevantes.',
  },
  { id: 'threshold', label: 'Umbral', summary: 'Todos los que superan una similitud mínima, sin límite de número.' },
  {
    id: 'mmr',
    label: 'Umbral y MMR',
    summary: 'De los que superan el umbral, k elegidos con MMR: relevantes y distintos de los ya elegidos.',
  },
]

const index = buildIndex(policyDocuments)

function score(value: number): string {
  return value.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function verdictText(item: ScoredDocument): string {
  const { verdict } = item
  switch (verdict.kind) {
    case 'picked':
      if (verdict.mmrScore === null || verdict.closestPicked === null) {
        return `Elegido, ${verdict.rank}.º`
      }
      return `Elegido, ${verdict.rank}.º: MMR ${score(verdict.mmrScore)}; se parece ${score(verdict.closestPicked.similarity)} a ${verdict.closestPicked.id}`
    case 'outside-top-k':
      return 'Fuera de los k primeros'
    case 'below-threshold':
      return 'Por debajo del umbral'
    case 'not-reached':
      return verdict.closestPicked
        ? `Sin hueco: se parece ${score(verdict.closestPicked.similarity)} a ${verdict.closestPicked.id}`
        : 'Sin hueco'
  }
}

type SliderFieldProps = {
  label: string
  value: number
  display: string
  min: number
  max: number
  step: number
  disabled: boolean
  note: string
  onChange: (value: number) => void
}

function SliderField({ label, value, display, min, max, step, disabled, note, onChange }: SliderFieldProps) {
  return (
    <fieldset className={cn('min-w-0', disabled && 'opacity-60')} disabled={disabled}>
      <legend className="flex w-full items-baseline justify-between gap-3 text-ui">
        <span>{label}</span>
        <span className="font-medium tabular-nums">{display}</span>
      </legend>
      <Slider
        className="mt-3"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={[value]}
        disabled={disabled}
        onValueChange={([next]) => onChange(next ?? value)}
      />
      <p className="mt-2 text-sm text-ink-muted">{note}</p>
    </fieldset>
  )
}

export function RetrievalLab() {
  const counter = useTokenCounter()
  const baseId = useId()
  const [queryId, setQueryId] = useState(retrievalQueries[0]?.id ?? '')
  const [settings, setSettings] = useState<RetrievalSettings>({ method: 'top-k', k: 3, threshold: 0.2, lambda: 0.5 })

  const query = retrievalQueries.find((candidate) => candidate.id === queryId) ?? retrievalQueries[0]
  const results = useMemo(
    () => (query ? retrieve(index, policyDocuments, query.text, settings) : []),
    [query, settings],
  )
  const picked = results
    .filter((item) => item.verdict.kind === 'picked')
    .toSorted((a, b) =>
      a.verdict.kind === 'picked' && b.verdict.kind === 'picked' ? a.verdict.rank - b.verdict.rank : 0,
    )
  const prompt: UserMessage = {
    role: 'user',
    content: `Contexto:\n${
      picked.length === 0
        ? '(ningún documento)'
        : picked.map((item) => `[${item.document.id}] ${item.document.title}: ${item.document.text}`).join('\n')
    }\n\nPregunta: ${query?.text ?? ''}`,
  }
  const usesK = settings.method !== 'threshold'
  const usesThreshold = settings.method !== 'top-k'
  const method = methods.find((candidate) => candidate.id === settings.method)

  return (
    <div>
      <fieldset className="border-b border-rule px-4 py-4 sm:px-5">
        <legend className="sr-only">Pregunta</legend>
        <p className="mb-3 text-sm text-ink-muted">Pregunta del cliente</p>
        <RadioGroup value={queryId} onValueChange={setQueryId} className="gap-2">
          {retrievalQueries.map((candidate) => {
            const id = `${baseId}-${candidate.id}`
            return (
              <div key={candidate.id} className="flex items-start gap-3">
                <RadioGroupItem id={id} value={candidate.id} className="mt-1" />
                <label htmlFor={id} className="min-w-0 cursor-pointer text-ui leading-snug">
                  {candidate.text}
                </label>
              </div>
            )
          })}
        </RadioGroup>
      </fieldset>

      <div className="flex flex-col gap-4 border-b border-rule px-4 py-4 sm:px-5">
        <div className="flex flex-col gap-2">
          <ToggleGroup
            type="single"
            variant="outline"
            value={settings.method}
            onValueChange={(value) => {
              const next = methods.find((candidate) => candidate.id === value)
              if (next) {
                setSettings((previous) => ({ ...previous, method: next.id }))
              }
            }}
            aria-label="Cómo se eligen los documentos"
            className="flex-wrap"
          >
            {methods.map((candidate) => (
              <ToggleGroupItem key={candidate.id} value={candidate.id}>
                {candidate.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <p className="text-sm text-ink-muted">{method?.summary}</p>
        </div>
        <div className="grid gap-x-8 gap-y-4 sm:grid-cols-3">
          <SliderField
            label="k"
            value={settings.k}
            display={String(settings.k)}
            min={1}
            max={6}
            step={1}
            disabled={!usesK}
            note={usesK ? 'Cuántos documentos como máximo.' : 'El umbral no fija un número.'}
            onChange={(k) => setSettings((previous) => ({ ...previous, k }))}
          />
          <SliderField
            label="Umbral de similitud"
            value={settings.threshold}
            display={score(settings.threshold)}
            min={0}
            max={0.6}
            step={0.01}
            disabled={!usesThreshold}
            note={usesThreshold ? 'Por debajo, el documento no entra.' : 'Top-k fijo no mira la similitud.'}
            onChange={(threshold) => setSettings((previous) => ({ ...previous, threshold }))}
          />
          <SliderField
            label="λ de MMR"
            value={settings.lambda}
            display={score(settings.lambda)}
            min={0}
            max={1}
            step={0.05}
            disabled={settings.method !== 'mmr'}
            note="1 ordena solo por relevancia; cuanto más bajo, más castiga parecerse a lo ya elegido."
            onChange={(lambda) => setSettings((previous) => ({ ...previous, lambda }))}
          />
        </div>
      </div>

      <div className="grid lg:grid-cols-2">
        <section
          aria-label="Documentos ordenados por similitud"
          className="px-4 py-4 sm:px-5 lg:border-r lg:border-rule"
        >
          <h3 className="type-label mb-3 text-sm text-ink-muted">Similitud coseno con la pregunta (TF-IDF)</h3>
          <ol className="flex flex-col gap-2.5">
            {results.map((item) => {
              const chosen = item.verdict.kind === 'picked'
              return (
                <li key={item.document.id} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-2">
                  <span className={cn('font-mono text-xs leading-5', chosen ? 'text-ok' : 'text-ink-muted')}>
                    {item.document.id}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className={cn('text-sm leading-snug', chosen ? 'font-medium text-ink' : 'text-ink-muted')}>
                        {item.document.title}
                      </span>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 text-sm leading-snug',
                          chosen ? 'text-ok' : 'text-ink-muted',
                        )}
                      >
                        {chosen ? <CircleCheck aria-hidden className="size-3.5 shrink-0" /> : null}
                        {verdictText(item)}
                      </span>
                    </div>
                    <div className="mt-1 grid grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-x-2">
                      <div aria-hidden className="relative h-1.5 rounded-full bg-sunken">
                        <div
                          className={cn('h-full rounded-full', chosen ? 'bg-ok' : 'bg-rule-strong')}
                          style={{ width: `${Math.min(item.relevance, 1) * 100}%` }}
                        />
                        {usesThreshold ? (
                          <div
                            className="absolute -top-0.5 h-2.5 w-0.5 bg-warn"
                            style={{ left: `${settings.threshold * 100}%` }}
                          />
                        ) : null}
                      </div>
                      <span className="text-right font-mono text-xs text-ink-muted tabular-nums">
                        {score(item.relevance)}
                      </span>
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
        <section aria-label="Lo que recibe el modelo" className="border-t border-rule px-4 py-4 sm:px-5 lg:border-t-0">
          <h3 className="type-label mb-3 text-sm text-ink-muted">Lo que recibe el modelo</h3>
          <MessageView message={prompt} />
          <p className="mt-3 text-sm text-ink-muted tabular-nums">
            {picked.length === 1 ? '1 documento' : `${picked.length} documentos`}
            {counter ? `, ${formatCount(counter(JSON.stringify(prompt)))} tokens con la pregunta.` : '.'} La similitud
            se calcula aquí mismo con TF-IDF, que cuenta palabras compartidas; un modelo de embeddings compara
            significados, pero el umbral, k y MMR funcionan igual con sus puntuaciones.
          </p>
        </section>
      </div>
    </div>
  )
}
