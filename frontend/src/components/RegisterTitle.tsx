export default function RegisterTitle({ title, count, as: Heading = 'h1' }: {
  title: string
  count?: number
  as?: 'h1' | 'h2'
}) {
  return <div className="workspace-register-heading">
    <Heading className="workspace-register-title">{title}</Heading>
    {count !== undefined && <span className="workspace-record-count" role="status" aria-label={`${title} count`}>{count}</span>}
  </div>
}
