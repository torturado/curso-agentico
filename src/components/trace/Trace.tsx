import type { ReactNode } from 'react'
import type { ChatMessage, ToolCall } from '@/agent/types'
import { cn } from '@/lib/utils'
import { JsonView } from './JsonView'
import { roleStyle } from './roles'

type WireProps = {
  /** Who wrote this row: a message role, or the harness itself. */
  speaker: keyof typeof roleStyle
  /** Text shown next to the role name, such as a tool_call_id. */
  meta?: ReactNode
  /** Overrides the role name, for rows the harness writes rather than a message. */
  label?: string
  children: ReactNode
  className?: string
}

/** A single row in a trace: a coloured rail, the role name and its content. */
export function Wire({ speaker, meta, label, children, className }: WireProps) {
  const style = roleStyle[speaker]
  return (
    <div className={cn('relative grid grid-cols-[3px_minmax(0,1fr)] gap-x-3', className)}>
      <span aria-hidden className={cn('rounded-full', style.rail)} />
      <div className="min-w-0 py-0.5">
        <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className={cn('type-label', style.text)}>{label ?? style.label}</span>
          {meta ? <span className="font-mono text-xs wrap-anywhere text-ink-muted">{meta}</span> : null}
        </div>
        <div className="mt-0.5 min-w-0">{children}</div>
      </div>
    </div>
  )
}

export function ToolCallView({ call }: { call: ToolCall }) {
  let args: unknown = call.function.arguments
  try {
    args = JSON.parse(call.function.arguments)
  } catch {
    // Malformed arguments are shown verbatim; that is the point of showing them.
  }
  return (
    <div className="mt-1.5 rounded-md border border-rule bg-sunken/60 px-3 py-2">
      <div className="flex flex-wrap items-baseline gap-x-2 font-mono text-code">
        <span className="font-semibold text-wire-tool">{call.function.name}</span>
        <span className="text-xs text-ink-muted">{call.id}</span>
      </div>
      <JsonView value={args} compact className="mt-1" />
    </div>
  )
}

export function MessageView({ message }: { message: ChatMessage }) {
  if (message.role === 'tool') {
    return (
      <Wire speaker="tool" meta={message.tool_call_id}>
        <JsonView value={message.content} compact />
      </Wire>
    )
  }
  if (message.role === 'assistant') {
    return (
      <Wire speaker="assistant">
        {message.content ? <p className="text-ui leading-snug whitespace-pre-line">{message.content}</p> : null}
        {message.tool_calls?.map((call) => (
          <ToolCallView key={call.id} call={call} />
        ))}
      </Wire>
    )
  }
  return (
    <Wire speaker={message.role}>
      <p
        className={cn(
          'leading-snug whitespace-pre-line',
          message.role === 'system' ? 'text-sm text-ink-muted' : 'text-ui',
        )}
      >
        {message.content}
      </p>
    </Wire>
  )
}

type TraceProps = {
  messages: Array<ChatMessage>
  className?: string
}

/** A conversation as the model receives it, one wire per message. */
export function Trace({ messages, className }: TraceProps) {
  return (
    <ol className={cn('flex flex-col gap-3', className)}>
      {messages.map((message, index) => (
        // Messages have no ids of their own; position in the transcript is their identity.
        // oxlint-disable-next-line react/no-array-index-key
        <li key={index}>
          <MessageView message={message} />
        </li>
      ))}
    </ol>
  )
}
