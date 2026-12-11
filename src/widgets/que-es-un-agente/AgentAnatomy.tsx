import { ArrowLeftRight, ArrowUpDown } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Trace } from '@/components/trace/Trace'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { anatomyParts } from './anatomy-parts'
import type { AnatomyPart, AnatomyPartId } from './anatomy-parts'

type View = 'con' | 'sin'

function partById(id: AnatomyPartId): AnatomyPart {
  const part = anatomyParts.find((candidate) => candidate.id === id)
  if (!part) {
    throw new Error(`Falta la pieza ${id} en anatomy-parts.ts.`)
  }
  return part
}

type PartButtonProps = {
  id: AnatomyPartId
  selected: AnatomyPartId
  onSelect: (id: AnatomyPartId) => void
  className?: string
}

function PartButton({ id, selected, onSelect, className }: PartButtonProps) {
  const isSelected = id === selected
  return (
    <Button
      variant={isSelected ? 'default' : 'outline'}
      aria-pressed={isSelected}
      onClick={() => onSelect(id)}
      className={cn('h-auto min-h-9 w-full py-2 whitespace-normal', className)}
    >
      {partById(id).label}
    </Button>
  )
}

function Connector() {
  return (
    <div aria-hidden className="flex justify-center text-ink-muted">
      <ArrowUpDown className="size-4 md:hidden" />
      <ArrowLeftRight className="hidden size-4 md:block" />
    </div>
  )
}

/** The book's anatomy figure: pick a part, then compare a trace with and without it. */
export function AgentAnatomy() {
  const [selected, setSelected] = useState<AnatomyPartId>('herramientas')
  const [view, setView] = useState<View>('con')
  const part = partById(selected)

  return (
    <div>
      <fieldset className="border-b border-rule px-4 py-4 sm:px-5">
        <legend className="sr-only">Piezas de un agente</legend>
        <div className="grid items-center gap-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,2.2fr)_auto_minmax(0,1fr)] md:gap-3">
          <PartButton id="usuario" selected={selected} onSelect={setSelected} />
          <Connector />
          <div className="rounded-lg border border-dashed border-rule-strong px-3 pt-2 pb-3">
            <p className="type-label text-sm text-ink-muted">Agente</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <PartButton id="llm" selected={selected} onSelect={setSelected} className="col-span-2" />
              <PartButton id="memoria" selected={selected} onSelect={setSelected} />
              <PartButton id="herramientas" selected={selected} onSelect={setSelected} />
              <PartButton id="planificacion" selected={selected} onSelect={setSelected} className="col-span-2" />
            </div>
          </div>
          <Connector />
          <PartButton id="entorno" selected={selected} onSelect={setSelected} />
        </div>
      </fieldset>

      <div className="px-4 py-4 sm:px-5">
        <p className="type-heading text-h3" aria-live="polite">
          {part.label}
        </p>
        <dl className="mt-2 flex max-w-lesson flex-col gap-2 text-ui leading-snug">
          <div>
            <dt className="type-label text-sm text-ink-muted">Qué hace</dt>
            <dd>{part.does}</dd>
          </div>
          <div>
            <dt className="type-label text-sm text-ink-muted">Si falta</dt>
            <dd>{part.symptom}</dd>
          </div>
        </dl>

        <Tabs value={view} onValueChange={(value) => setView(value === 'sin' ? 'sin' : 'con')} className="mt-4 gap-0">
          <TabsList>
            <TabsTrigger value="con">Con la pieza</TabsTrigger>
            <TabsTrigger value="sin">Sin la pieza</TabsTrigger>
          </TabsList>
          <p className="mt-2 text-sm text-ink-muted">
            {view === 'sin' ? `${part.withoutLabel}.` : 'El agente completo.'} Trayectoria escrita a mano para ilustrar
            el síntoma.
          </p>
          <TabsContent value="con" className="mt-3">
            <Trace messages={part.withPart} />
          </TabsContent>
          <TabsContent value="sin" className="mt-3">
            <Trace messages={part.withoutPart} />
          </TabsContent>
        </Tabs>

        <p className="mt-4 border-t border-rule pt-3 text-sm text-ink-muted">
          Lo ves a fondo en el{' '}
          <Link
            to={`/modulo/${part.module.slug}`}
            className="text-ink underline decoration-rule-strong underline-offset-4 hover:decoration-current"
          >
            módulo {part.module.number}: {part.module.title}
          </Link>
          .
        </p>
      </div>
    </div>
  )
}
