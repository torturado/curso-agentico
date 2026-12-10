import type { ChatMessage } from '@/agent/types'
import type { TokenCounter } from '@/lib/tokens'
import {
  KEY_FACT,
  SUMMARY_BLOCK,
  SUMMARY_BLOCKS,
  TURN_COUNT,
  compressedSummaries,
  mentionsKeyFact,
  runningSummaries,
  summaryMessage,
  systemMessage,
  turnMessages,
} from './conversation'

export type StrategyId = 'full' | 'trim' | 'summary' | 'resummary'

export type SummaryStep = { throughTurn: number; text: string; keepsFact: boolean }

export type StrategyOutcome =
  | {
      fits: true
      messages: Array<ChatMessage>
      tokens: number
      /** Messages of the conversation that are not sent, counted from the start. */
      omitted: number
      /** Every summary written so far, oldest first; empty when nothing had to be summarised. */
      summaries: Array<SummaryStep>
      knowsFact: boolean
    }
  | { fits: false; tokens: number; summaries: Array<SummaryStep> }

/** Tokens of one message as sent: its JSON, counted with o200k_base. */
export function messageTokens(counter: TokenCounter, message: ChatMessage): number {
  return counter(JSON.stringify(message))
}

function total(counter: TokenCounter, messages: Array<ChatMessage>): number {
  return messages.reduce((sum, message) => sum + messageTokens(counter, message), 0)
}

/** Everything the harness has recorded by the time it answers turn 20. */
export function fullConversation(): Array<ChatMessage> {
  return [systemMessage, ...turnMessages(1, TURN_COUNT)]
}

/** An assistant message with tool_calls and the tool messages that answer it travel together. */
function groupToolCalls(messages: Array<ChatMessage>): Array<Array<ChatMessage>> {
  const groups: Array<Array<ChatMessage>> = []
  for (const message of messages) {
    const last = groups.at(-1)
    const opener = last?.[0]
    const answersOpener =
      message.role === 'tool' &&
      opener?.role === 'assistant' &&
      opener.tool_calls?.some((call) => call.id === message.tool_call_id) === true
    if (last && answersOpener) {
      last.push(message)
    } else {
      groups.push([message])
    }
  }
  return groups
}

/**
 * Keeps the system prompt and the longest run of newest messages that fits,
 * never splitting a tool call from its results. Fails if the latest user
 * message does not make it in.
 */
function trim(counter: TokenCounter, budget: number): StrategyOutcome {
  const conversation = turnMessages(1, TURN_COUNT)
  const groups = groupToolCalls(conversation)
  let used = messageTokens(counter, systemMessage)
  let start = groups.length
  while (start > 0) {
    const size = total(counter, groups[start - 1] ?? [])
    if (used + size > budget) {
      break
    }
    used += size
    start -= 1
  }
  const kept = groups.slice(start).flat()
  const lastUser = conversation.findLastIndex((message) => message.role === 'user')
  const omitted = conversation.length - kept.length
  if (omitted > lastUser) {
    return { fits: false, tokens: total(counter, [systemMessage, ...conversation.slice(lastUser)]), summaries: [] }
  }
  const messages = [systemMessage, ...kept]
  return { fits: true, messages, tokens: used, omitted, summaries: [], knowsFact: mentionsKeyFact(messages) }
}

/**
 * Summarises the oldest unsummarised block of four turns until the request
 * fits. The summary replaces those turns; later turns stay raw.
 */
function summarise(counter: TokenCounter, budget: number, summaries: Array<string>): StrategyOutcome {
  const steps: Array<SummaryStep> = []
  let last: { messages: Array<ChatMessage>; tokens: number } | null = null
  for (let blocks = 0; blocks <= SUMMARY_BLOCKS; blocks += 1) {
    const throughTurn = blocks * SUMMARY_BLOCK
    const summary = blocks === 0 ? undefined : summaries[blocks - 1]
    if (summary !== undefined) {
      steps.push({ throughTurn, text: summary, keepsFact: summary.toLowerCase().includes(KEY_FACT) })
    }
    const messages = [
      systemMessage,
      ...(summary === undefined ? [] : [summaryMessage(summary, throughTurn)]),
      ...turnMessages(throughTurn + 1, TURN_COUNT),
    ]
    const tokens = total(counter, messages)
    last = { messages, tokens }
    if (tokens <= budget) {
      return {
        fits: true,
        messages,
        tokens,
        omitted: turnMessages(1, throughTurn).length,
        summaries: steps,
        knowsFact: mentionsKeyFact(messages),
      }
    }
  }
  return { fits: false, tokens: last?.tokens ?? 0, summaries: steps }
}

export function runStrategy(strategy: StrategyId, counter: TokenCounter, budget: number): StrategyOutcome {
  switch (strategy) {
    case 'full': {
      const messages = fullConversation()
      const tokens = total(counter, messages)
      return tokens <= budget
        ? { fits: true, messages, tokens, omitted: 0, summaries: [], knowsFact: mentionsKeyFact(messages) }
        : { fits: false, tokens, summaries: [] }
    }
    case 'trim':
      return trim(counter, budget)
    case 'summary':
      return summarise(counter, budget, runningSummaries)
    case 'resummary':
      return summarise(counter, budget, compressedSummaries)
  }
}
