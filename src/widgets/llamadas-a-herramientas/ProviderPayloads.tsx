import { useId, useMemo, useState } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { CodeLines } from './CodeLines'
import { buildPayloads } from './provider-payloads'
import type { ResultKind } from './shipping-call'

/** One tool call and its result in the wire format of each provider, side by side in tabs. */
export function ProviderPayloads() {
  const [result, setResult] = useState<ResultKind>('ok')
  const payloads = useMemo(() => buildPayloads(result), [result])
  const resultLabelId = useId()

  return (
    <Tabs defaultValue="chat-completions" className="gap-0">
      <div className="flex flex-col gap-3 border-b border-rule px-4 py-3 sm:px-5">
        <TabsList className="flex-wrap group-data-horizontal/tabs:h-auto">
          {payloads.map((payload) => (
            <TabsTrigger key={payload.id} value={payload.id} className="flex-none">
              {payload.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span id={resultLabelId} className="text-sm text-ink-muted">
            Resultado de cotizar_envio
          </span>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={result}
            onValueChange={(value) => {
              if (value === 'ok' || value === 'error') {
                setResult(value)
              }
            }}
            aria-labelledby={resultLabelId}
          >
            <ToggleGroupItem value="ok">Correcto</ToggleGroupItem>
            <ToggleGroupItem value="error">Con error</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>
      {payloads.map((payload) => (
        <TabsContent key={payload.id} value={payload.id} className="px-4 py-4 sm:px-5">
          <p className="text-ui leading-snug">{payload.summary}</p>
          <p className="mt-1 text-sm text-ink-muted">
            <span className="rounded-sm bg-ink/10 px-1 font-semibold text-ink">Resaltado</span>: {payload.link}
          </p>
          <ol className="mt-4 flex flex-col gap-5">
            {payload.sections.map((section, index) => (
              <li key={section.title}>
                <h4 className="type-label text-sm">
                  <span className="text-ink-muted tabular-nums">{index + 1}.</span> {section.title}
                </h4>
                <p className="mt-0.5 text-sm leading-snug text-ink-muted">{section.caption}</p>
                <CodeLines body={section.body} highlight={section.highlight} className="mt-1.5" />
              </li>
            ))}
          </ol>
        </TabsContent>
      ))}
    </Tabs>
  )
}
