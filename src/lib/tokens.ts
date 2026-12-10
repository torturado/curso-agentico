import { useEffect, useState } from 'react'

export type TokenCounter = (text: string) => number

let loading: Promise<TokenCounter> | null = null

/**
 * Loads the o200k_base tokenizer (used by OpenAI's GPT-4o family and gpt-oss)
 * on first use. It is about 2 MB, so it is only fetched by widgets that need it.
 * Other model families use other tokenizers, so counts are close but not exact
 * for them.
 */
export function loadTokenCounter(): Promise<TokenCounter> {
  // Text that merely contains a special-token string such as "<|endoftext|>" is
  // counted as ordinary text, as an API does with user content, instead of throwing.
  loading ??= import('gpt-tokenizer/encoding/o200k_base').then(
    ({ countTokens }) =>
      (text: string) =>
        countTokens(text, { disallowedSpecial: new Set() }),
  )
  return loading
}

/** Returns a token counter once the tokenizer has loaded, or null while it loads. */
export function useTokenCounter(): TokenCounter | null {
  const [counter, setCounter] = useState<TokenCounter | null>(null)
  useEffect(() => {
    let active = true
    void loadTokenCounter().then((count) => {
      if (active) {
        setCounter(() => count)
      }
    })
    return () => {
      active = false
    }
  }, [])
  return counter
}

export function formatCount(value: number): string {
  return value.toLocaleString('es-ES')
}
