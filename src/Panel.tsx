import type { ReactNode } from 'react'

/** A framed board section: an English heading, its Japanese label, and optional meta at the right. */
export function Panel({
  title,
  jp,
  meta,
  className,
  children,
}: {
  title: string
  jp?: string
  meta?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section className={className ? `panel ${className}` : 'panel'} aria-label={title}>
      <header className="panel-head">
        <h2>
          {title}
          {jp && <span className="panel-jp" lang="ja">{jp}</span>}
        </h2>
        {meta != null && <span className="panel-meta">{meta}</span>}
      </header>
      <div className="panel-body">{children}</div>
    </section>
  )
}
