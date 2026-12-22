import type { ReactNode } from 'react'
import RegisterTitle from './RegisterTitle'

export default function PageHeading({
  eyebrow,
  title,
  count,
  description,
  actions,
}: {
  eyebrow?: string
  title: string
  count?: number
  description?: string
  actions?: ReactNode
}) {
  return (
    <header className="page-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        {count === undefined ? <h1>{title}</h1> : <RegisterTitle title={title} count={count} />}
        {description && <p className="page-description">{description}</p>}
      </div>
      {actions && <div className="page-heading-actions">{actions}</div>}
    </header>
  )
}
