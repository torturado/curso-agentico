import { BookOpen, CalendarClock, Lightbulb, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const kinds = {
  /** A claim or recommendation from "An Illustrated Guide to AI Agents". */
  libro: { icon: BookOpen, title: 'Lo que dice el libro', tone: 'text-wire-system' },
  /** The course's own addition, not from the book. */
  propia: { icon: Lightbulb, title: 'Nota propia, no del libro', tone: 'text-wire-assistant' },
  /** A fact that changes over time, checked against current documentation. */
  actual: { icon: CalendarClock, title: 'Dato con fecha', tone: 'text-wire-user' },
  /** A trap that breaks real agents. */
  aviso: { icon: TriangleAlert, title: 'Cuidado', tone: 'text-fail' },
} as const

type AsideProps = {
  kind: keyof typeof kinds
  /** Replaces the default heading for this kind. */
  title?: string
  children: ReactNode
}

/** Marks where a claim comes from: the book, the course itself, dated documentation, or a warning. */
export function Aside({ kind, title, children }: AsideProps) {
  const { icon: Icon, title: defaultTitle, tone } = kinds[kind]
  return (
    <aside className="my-6 grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 border-l-2 border-rule-strong py-1 pl-4">
      <Icon aria-hidden className={cn('mt-1 size-4', tone)} />
      <div className="min-w-0">
        <p className={cn('type-label text-sm', tone)}>{title ?? defaultTitle}</p>
        <div className="prose-lesson mt-1 text-ui">{children}</div>
      </div>
    </aside>
  )
}
