import type { Role } from '@/agent/types'

/** One colour per role, used for rails, labels and nothing else. */
export const roleStyle: Record<Role | 'harness', { label: string; text: string; rail: string; tint: string }> = {
  system: { label: 'system', text: 'text-wire-system', rail: 'bg-wire-system', tint: 'bg-wire-system/8' },
  user: { label: 'user', text: 'text-wire-user', rail: 'bg-wire-user', tint: 'bg-wire-user/8' },
  assistant: {
    label: 'assistant',
    text: 'text-wire-assistant',
    rail: 'bg-wire-assistant',
    tint: 'bg-wire-assistant/8',
  },
  tool: { label: 'tool', text: 'text-wire-tool', rail: 'bg-wire-tool', tint: 'bg-wire-tool/8' },
  harness: { label: 'harness', text: 'text-wire-harness', rail: 'bg-wire-harness', tint: 'bg-wire-harness/8' },
}
