import { cn } from '@/lib/utils'

type JsonViewProps = {
  value: unknown
  className?: string
  /** Pretty-print with indentation (default) or keep on one line like the wire format. */
  compact?: boolean
}

type Token = { text: string; kind: 'key' | 'string' | 'number' | 'literal' | 'punct'; offset: number }

const TOKEN_PATTERN =
  /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],:])|(\s+)|([^])/g

function tokenize(source: string): Array<Token> {
  const tokens: Array<Omit<Token, 'offset'>> = []
  for (const match of source.matchAll(TOKEN_PATTERN)) {
    const [, str, colon, num, literal, punct, space, other] = match
    if (str !== undefined) {
      tokens.push({ text: str, kind: colon ? 'key' : 'string' })
      if (colon) {
        tokens.push({ text: colon, kind: 'punct' })
      }
    } else if (num !== undefined) {
      tokens.push({ text: num, kind: 'number' })
    } else if (literal !== undefined) {
      tokens.push({ text: literal, kind: 'literal' })
    } else if (punct !== undefined) {
      tokens.push({ text: punct, kind: 'punct' })
    } else if (space !== undefined) {
      tokens.push({ text: space, kind: 'punct' })
    } else if (other !== undefined) {
      tokens.push({ text: other, kind: 'punct' })
    }
  }
  let offset = 0
  return tokens.map((token) => {
    const start = offset
    offset += token.text.length
    return { ...token, offset: start }
  })
}

const kindClass: Record<Token['kind'], string> = {
  key: 'text-wire-system',
  string: 'text-wire-assistant',
  number: 'text-wire-tool',
  literal: 'text-wire-tool',
  punct: 'text-ink-muted',
}

/** Read-only JSON with light syntax colouring. Strings stay exactly as serialised. */
export function JsonView({ value, className, compact = false }: JsonViewProps) {
  const source = typeof value === 'string' ? value : JSON.stringify(value, null, compact ? undefined : 2)
  const tokens = tokenize(source)
  return (
    <pre className={cn('font-mono text-code break-words whitespace-pre-wrap', className)}>
      <code>
        {tokens.map((token) => (
          <span key={token.offset} className={kindClass[token.kind]}>
            {token.text}
          </span>
        ))}
      </code>
    </pre>
  )
}
