const projectStatuses = ['Active', 'Paused', 'Cancelled', 'Completed']
const storeStatuses = ['Pre-opening', 'Open', 'Closed']

export default function StatusBadge({
  kind,
  value,
}: {
  kind: 'project' | 'store'
  value: number
}) {
  const label =
    kind === 'project'
      ? projectStatuses[value] ?? `Unknown (${value})`
      : storeStatuses[value] ?? `Unknown (${value})`

  return <span className={`status-badge status-${kind}-${value}`} title={label}>{label}</span>
}
