import { useId } from 'react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Observable outcomes, listed under the module title. */
export function Objectives({ items }: { items: ReadonlyArray<ReactNode> }) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="mt-6 mb-10 border-y border-rule py-4">
      <h2 id={headingId} className="type-label text-sm text-ink-muted">
        Al terminar este módulo podrás
      </h2>
      <ul className="mt-2 flex flex-col gap-1.5">
        {items.map((item, index) => (
          // Authored, fixed list.
          // oxlint-disable-next-line react/no-array-index-key
          <li key={index} className="grid grid-cols-[1.25rem_minmax(0,1fr)] text-ui leading-snug">
            <span aria-hidden className="text-ink-muted">
              –
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

type FigureProps = {
  /** What the learner should try or notice. Read before the widget, so keep it short. */
  caption?: ReactNode
  children: ReactNode
  className?: string
}

/** Frames an interactive widget at the wider page measure. */
export function Figure({ caption, children, className }: FigureProps) {
  return (
    <figure className={cn('lesson-wide my-10', className)}>
      {caption ? <figcaption className="mb-3 max-w-lesson text-sm text-ink-muted">{caption}</figcaption> : null}
      <div className="rounded-lg border border-rule-strong bg-surface">{children}</div>
    </figure>
  )
}

export type SourceItem = {
  title: string
  /** Authors and year, or the publisher for documentation. */
  by: string
  url: string
  /** What this source is for, in one line. */
  note?: string
}

/** Sources for the module: papers, specifications, documentation and the books it cites. */
export function Sources({ items }: { items: ReadonlyArray<SourceItem> }) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="mt-14 border-t border-rule pt-6">
      <h2 id={headingId} className="type-heading text-h3">
        Fuentes
      </h2>
      <ul className="mt-3 flex max-w-lesson flex-col gap-3">
        {items.map((item) => (
          <li key={item.url} className="text-ui leading-snug">
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="font-medium underline decoration-rule-strong underline-offset-4 hover:decoration-current"
            >
              {item.title}
            </a>
            <span className="text-ink-muted">, {item.by}.</span>
            {item.note ? <span className="block text-sm text-ink-muted">{item.note}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
