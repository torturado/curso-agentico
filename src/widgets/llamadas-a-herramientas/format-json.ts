import type { JsonValue } from '@/agent/types'

/** Lines to mark: those containing a text, or every line of a block between two markers. */
export type Highlight = { kind: 'contains'; text: string } | { kind: 'block'; from: string; to: string }

const INLINE_WIDTH = 76

/**
 * Pretty-prints JSON for reading: objects and arrays that only hold primitives
 * stay on one line when they fit, everything else gets one member per line.
 * `prefixWidth` is the width of the key already written before the value.
 */
export function formatJson(value: JsonValue, indent = '', prefixWidth = 0): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value)
  }
  const isArray = Array.isArray(value)
  const entries: Array<[string | null, JsonValue]> = isArray
    ? value.map((item): [string | null, JsonValue] => [null, item])
    : Object.entries(value)
  const [open, close] = isArray ? ['[', ']'] : ['{', '}']
  if (entries.length === 0) {
    return `${open}${close}`
  }
  const member = ([key, item]: [string | null, JsonValue], inner: string) => {
    const prefix = key === null ? '' : `${JSON.stringify(key)}: `
    return `${prefix}${formatJson(item, inner, prefix.length)}`
  }
  if (entries.every(([, item]) => item === null || typeof item !== 'object')) {
    const inline = `${open} ${entries.map((entry) => member(entry, indent)).join(', ')} ${close}`
    if (indent.length + prefixWidth + inline.length <= INLINE_WIDTH) {
      return inline
    }
  }
  const inner = `${indent}  `
  return `${open}\n${entries.map((entry) => `${inner}${member(entry, inner)}`).join(',\n')}\n${indent}${close}`
}

/** Indexes of the lines a highlight covers. */
export function highlightedLines(lines: ReadonlyArray<string>, highlight: Highlight | null): Set<number> {
  const marked = new Set<number>()
  if (!highlight) {
    return marked
  }
  let inside = false
  for (const [index, line] of lines.entries()) {
    if (highlight.kind === 'contains') {
      if (line.includes(highlight.text)) {
        marked.add(index)
      }
      continue
    }
    if (line.includes(highlight.from)) {
      inside = true
    }
    if (inside) {
      marked.add(index)
    }
    if (line.includes(highlight.to)) {
      inside = false
    }
  }
  return marked
}
