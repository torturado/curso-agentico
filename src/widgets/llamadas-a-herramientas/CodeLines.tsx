import type { JsonValue } from '@/agent/types'
import { JsonView } from '@/components/trace/JsonView'
import { cn } from '@/lib/utils'
import { formatJson, highlightedLines } from './format-json'
import type { Highlight } from './format-json'

type CodeLinesProps = {
  /** JSON is pretty-printed and coloured; text is shown as it is. */
  body: { kind: 'json'; value: JsonValue } | { kind: 'text'; text: string }
  highlight?: Highlight | null
  className?: string
}

/**
 * A wire payload shown line by line, so lines can be highlighted and long
 * lines wrap with a hanging indent instead of falling back to the margin.
 */
export function CodeLines({ body, highlight = null, className }: CodeLinesProps) {
  const lines = (body.kind === 'json' ? formatJson(body.value) : body.text).split('\n')
  const marked = highlightedLines(lines, highlight)
  return (
    <div className={cn('rounded-md border border-rule bg-sunken/60 px-2 py-2', className)}>
      {lines.map((line, index) => {
        const text = line.trimStart()
        const indent = line.length - text.length
        return (
          <div
            // Lines are a fixed rendering of one payload; their position is their identity.
            // oxlint-disable-next-line react/no-array-index-key
            key={index}
            // A wrapped line continues two columns to the right of where it started.
            style={{ paddingLeft: `${indent + 2}ch`, textIndent: '-2ch' }}
            className={cn('rounded-sm font-mono text-code', marked.has(index) && 'bg-ink/10 font-semibold')}
          >
            {body.kind === 'json' ? (
              <JsonView value={text} />
            ) : (
              <pre className="font-mono text-code break-words whitespace-pre-wrap">{text === '' ? ' ' : text}</pre>
            )}
          </div>
        )
      })}
    </div>
  )
}
