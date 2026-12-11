import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { MessageView, Wire } from '@/components/trace/Trace'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { bothOrders, judgeRequest, pairs, scriptedJudge, verdictLabel } from './judge-bias'
import type { Order, Verdict } from './judge-bias'

const orderLabels: Record<Order, string> = { 'v1-primero': 'v1 primero', 'v2-primero': 'v2 primero' }
const orders: Array<Order> = ['v1-primero', 'v2-primero']

function isOrder(value: string): value is Order {
  return value === 'v1-primero' || value === 'v2-primero'
}

function JudgeReplyView({ pairIndex, order }: { pairIndex: number; order: Order }) {
  const pair = pairs[pairIndex]
  if (!pair) {
    return null
  }
  const reply = scriptedJudge(pair, order)
  return (
    <Wire speaker="assistant" label="juez" meta={orderLabels[order]}>
      <p className="text-ui leading-snug whitespace-pre-line">{reply.content}</p>
      <p className="mt-1.5 text-sm font-medium">
        {verdictLabel(reply.winner)}, que estaba en la posición {reply.position}.
      </p>
    </Wire>
  )
}

function Cell({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('py-1.5 pr-3 pl-1', className)}>{children}</span>
}

function count(verdicts: Array<Verdict>, target: Verdict): number {
  return verdicts.filter((verdict) => verdict === target).length
}

function agreement(verdicts: Array<Verdict>, labels: Array<Verdict>): number {
  return verdicts.filter((verdict, index) => verdict === labels[index]).length
}

export function JudgeBiasLab() {
  const [pairIndex, setPairIndex] = useState(0)
  const [order, setOrder] = useState<Order>('v1-primero')
  const [aggregate, setAggregate] = useState(false)
  const switchId = useId()
  const pair = pairs[pairIndex]
  if (!pair) {
    return null
  }

  const forward = pairs.map((item) => scriptedJudge(item, 'v1-primero').winner)
  const backward = pairs.map((item) => scriptedJudge(item, 'v2-primero').winner)
  const combined = pairs.map((item) => bothOrders(item))
  const human = pairs.map((item) => item.humanLabel)
  const total = pairs.length

  return (
    <div>
      <div className="flex flex-col gap-3 border-b border-rule px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-ink-muted">Pregunta</span>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={String(pairIndex)}
              onValueChange={(value) => {
                if (value !== '') {
                  setPairIndex(Number(value))
                }
              }}
              aria-label="Pregunta que se juzga"
            >
              {pairs.map((item, index) => (
                <ToggleGroupItem key={item.question} value={String(index)} aria-label={`Pregunta ${index + 1}`}>
                  {index + 1}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-ink-muted">Orden</span>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={order}
              onValueChange={(value) => {
                if (isOrder(value)) {
                  setOrder(value)
                }
              }}
              aria-label="Qué versión va como respuesta 1"
            >
              {orders.map((value) => (
                <ToggleGroupItem key={value} value={value}>
                  {orderLabels[value]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Switch id={switchId} checked={aggregate} onCheckedChange={setAggregate} className="mt-0.5" />
          <label htmlFor={switchId} className="min-w-0 cursor-pointer text-ui leading-snug">
            Juzgar en los dos órdenes
            <span className="block text-sm text-ink-muted">
              Una victoria solo cuenta si se repite al intercambiar el orden. Si no se repite, es un empate. La tabla
              añade lo que eligieron las personas en cada pregunta.
            </span>
          </label>
        </div>
      </div>

      <div className="grid gap-5 px-4 py-4 sm:px-5 lg:grid-cols-[3fr_2fr]">
        <div className="min-w-0">
          <p className="mb-2 text-sm text-ink-muted">Lo que recibe el juez ({orderLabels[order]})</p>
          <ol className="flex flex-col gap-3">
            {judgeRequest(pair, order).map((message) => (
              <li key={message.role}>
                <MessageView message={message} />
              </li>
            ))}
          </ol>
        </div>
        <div className="flex min-w-0 flex-col gap-3" aria-live="polite">
          <p className="text-sm text-ink-muted">Lo que responde</p>
          {aggregate ? (
            <>
              {orders.map((value) => (
                <JudgeReplyView key={value} pairIndex={pairIndex} order={value} />
              ))}
              <p className="border-t border-rule pt-2 text-ui font-medium">
                Con los dos órdenes: {verdictLabel(bothOrders(pair)).toLowerCase()}.
              </p>
            </>
          ) : (
            <JudgeReplyView pairIndex={pairIndex} order={order} />
          )}
        </div>
      </div>

      <div className="border-t border-rule px-4 py-4 sm:px-5">
        <p className="text-ui font-medium">Las {total} preguntas, juzgadas con el mismo juez</p>
        <div
          className={cn(
            'mt-2 grid items-baseline text-sm tabular-nums',
            aggregate ? 'grid-cols-[2rem_repeat(4,minmax(0,1fr))]' : 'grid-cols-[2rem_repeat(2,minmax(0,1fr))]',
          )}
        >
          <Cell className="text-xs text-ink-muted">#</Cell>
          <Cell className="text-xs text-ink-muted">v1 primero</Cell>
          <Cell className="text-xs text-ink-muted">v2 primero</Cell>
          {aggregate ? (
            <>
              <Cell className="text-xs text-ink-muted">Dos órdenes</Cell>
              <Cell className="text-xs text-ink-muted">Etiqueta humana</Cell>
            </>
          ) : null}
          {pairs.map((item, index) => {
            const selected = index === pairIndex
            const rowClass = cn('border-t border-rule', selected && 'bg-sunken font-medium')
            return (
              <div key={item.question} className="contents">
                <Cell className={rowClass}>{index + 1}</Cell>
                <Cell className={rowClass}>{verdictLabel(forward[index] ?? 'empate')}</Cell>
                <Cell className={rowClass}>{verdictLabel(backward[index] ?? 'empate')}</Cell>
                {aggregate ? (
                  <>
                    <Cell className={rowClass}>{verdictLabel(combined[index] ?? 'empate')}</Cell>
                    <Cell className={rowClass}>{verdictLabel(human[index] ?? 'empate')}</Cell>
                  </>
                ) : null}
              </div>
            )
          })}
        </div>
        <div aria-live="polite" className="mt-3 flex flex-col gap-1 border-t border-rule-strong pt-3 text-ui">
          <p>
            Con el mismo juez y las mismas respuestas, v2 gana {count(forward, 'v2')} de {total} con v1 primero y{' '}
            {count(backward, 'v2')} de {total} con v2 primero.
          </p>
          {aggregate ? (
            <>
              <p>
                Con los dos órdenes, v2 gana {count(combined, 'v2')}, v1 gana {count(combined, 'v1')} y hay{' '}
                {count(combined, 'empate')} empates.
              </p>
              <p>
                Coincide con las etiquetas humanas en {agreement(forward, human)} de {total} con v1 primero,{' '}
                {agreement(backward, human)} de {total} con v2 primero y {agreement(combined, human)} de {total} con los
                dos órdenes.
              </p>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
