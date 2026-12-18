import ProjectTabs, { projectLinks } from '../../components/ProjectTabs'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import PageHeading from '../../components/PageHeading'
import { fetchProject, fetchProductionOrder, fetchProductionOrders, getErrorMessage } from '../../lib/api'
import { formatDate, formatDateTime } from '../../lib/format'
import type { Project, ProductionOrderRecord, WorkshopProgressRecord } from '../../types'

const workshopOrder = ['Carpentry', 'Painting', 'Glass', 'Metal', 'Electrical', 'Packing & Shipping']

function statusTone(status: string) {
  if (status === 'Completed') return 'production-status production-status-complete'
  if (status === 'InProduction' || status === 'InProgress') return 'production-status production-status-active'
  if (status === 'Cancelled' || status === 'Blocked') return 'production-status production-status-alert'
  return 'production-status'
}

export function ProductionRegisterPage() {
  const [searchParams] = useSearchParams()
  const projectId = searchParams.get('projectId') ?? ''
  return <ProductionRegister key={projectId} projectId={projectId} />
}

function ProductionRegister({ projectId }: { projectId: string }) {
  const [project, setProject] = useState<Project | null>(null)
  const [orders, setOrders] = useState<ProductionOrderRecord[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    setIsLoading(true)
    void Promise.all([
      projectId ? fetchProject(projectId, controller.signal) : null,
      fetchProductionOrders(projectId || undefined, controller.signal),
    ]).then(([record, items]) => {
      setProject(record)
      setOrders(items)
      setError(null)
    }).catch((loadError: unknown) => {
      if (!controller.signal.aborted) setError(getErrorMessage(loadError))
    }).finally(() => { if (!controller.signal.aborted) setIsLoading(false) })
    return () => controller.abort()
  }, [projectId])

  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return orders.filter((order) => (statusFilter === 'all' || order.status === statusFilter) &&
      (!query || [order.projectNumber, order.orderNumber, order.brandName, order.mallName, order.scope, ...order.workshops.map((item) => item.workshopName)].join(' ').toLocaleLowerCase().includes(query)))
  }, [orders, search, statusFilter])

  return <div className="page-stack">
    <PageHeading eyebrow={projectId ? `Projects / ${project?.projectNumber ?? '…'} / Production` : 'Work / Production'} title={`Production Orders${orders.length ? ` (${orders.length})` : ''}`} description={projectId ? (project ? `${project.brandNameSnapshot} · ${project.mallNameSnapshot}` : 'Project Production') : 'Global register of Production Orders, drawing references and Workshop progress.'} />
    {projectId && <ProjectTabs projectId={projectId} active="Production" />}
    <section className="panel production-register-panel">
      <div className="production-register-toolbar">
        <label className="search-field"><span className="visually-hidden">Search Production Orders</span><input type="search" placeholder="Search Order Number, Project, Brand, Mall, Workshop…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <label className="field"><span>Order Status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option>{[...new Set(orders.map((order) => order.status))].sort().map((status) => <option key={status} value={status}>{status.replace(/([a-z])([A-Z])/g, '$1 $2')}</option>)}</select></label>
      </div>
      {isLoading && <div className="state-block">Loading Production Orders…</div>}
      {error && <div className="state-block state-error" role="alert"><strong>Production Orders could not be loaded</strong><p>{error}</p><button className="button button-secondary button-small" type="button" onClick={() => window.location.reload()}>Try again</button></div>}
      {!isLoading && !error && filtered.length === 0 && <div className="empty-state"><h2>{orders.length ? 'No Production Orders match' : 'No Production Orders recorded'}</h2><p>{orders.length ? 'Adjust the search or status filter.' : 'This register shows only Production Orders returned by the workspace API.'}</p></div>}
      {!isLoading && !error && filtered.length > 0 && <>
        <p className="projects-table-scroll-note">Scroll horizontally to view all columns.</p>
        <div className="table-scroll" role="region" aria-label="Production Orders register; scroll horizontally to view all columns" tabIndex={0}>
          <table className="data-table data-table--production"><thead><tr><th>Project Number</th><th>Order Number</th><th>Brand / Mall</th><th>Scope</th><th>Order Status</th><th>Initial Production Drawing</th><th>Current Production Drawing</th><th>Workshop Progress</th><th>Last Updated</th></tr></thead>
            <tbody>{filtered.map((order) => <tr key={order.id}><td><Link className="table-primary-link" to={projectLinks(order.projectId).Production}>{order.projectNumber}</Link></td><td><Link className="table-primary-link" to={projectId ? `/production/${order.id}` : projectLinks(order.projectId).Production}>{order.orderNumber}</Link></td><td>{order.brandName} · {order.mallName}</td><td title={order.scope}>{order.scope}</td><td><span className={statusTone(order.status)}>{order.status.replace(/([a-z])([A-Z])/g, '$1 $2')}</span></td><td>{order.initialDrawingRevisionNumber} · {order.initialDrawingStage}</td><td>{order.currentDrawingRevisionNumber} · {order.currentDrawingStage}</td><td>{order.workshops.filter((item) => item.status !== 'NotStarted').length} with recorded progress / {order.workshops.length} records</td><td>{formatDate(order.updatedAt)}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="projects-pagination"><span>Showing {filtered.length} of {orders.length} Production Orders</span><span className="read-only-label">Read only</span></div>
      </>}
    </section>
  </div>
}

export function ProductionOrderDetailPage() {
  const { orderId = '' } = useParams()
  const [order, setOrder] = useState<ProductionOrderRecord | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    setOrder(null)
    setError(null)
    setIsLoading(true)
    void fetchProductionOrder(orderId, controller.signal).then(setOrder).catch((loadError: unknown) => {
      if (!controller.signal.aborted) setError(getErrorMessage(loadError))
    }).finally(() => { if (!controller.signal.aborted) setIsLoading(false) })
    return () => controller.abort()
  }, [orderId])

  if (isLoading) return <div className="state-block">Loading Production Order…</div>
  if (error) return <div className="state-block state-error" role="alert"><strong>Production Order could not be loaded</strong><p>{error}</p><Link className="button button-secondary button-small" to="/production">Return to Production</Link></div>
  if (!order) return null

  const regularWorkshops = order.workshops.filter((item) => item.workshopName !== 'Pre-assembly')
  const legacyPreassembly = order.workshops.filter((item) => item.workshopName === 'Pre-assembly')
  const progressByName = new Map(regularWorkshops.map((item) => [item.workshopName, item]))

  return <div className="page-stack">
    <PageHeading eyebrow={`Projects / ${order.projectNumber} / Production`} title={order.orderNumber} description={`${order.brandName} · ${order.mallName} · ${order.scope}`} actions={<Link className="button button-secondary" to="/production">Return to Production Register</Link>} />
    <section className="detail-hero panel"><div className="detail-hero-main"><span className="project-avatar" aria-hidden="true">{order.projectNumber.slice(0, 2)}</span><div><p className="eyebrow"><Link to={`/projects/${order.projectId}`}>{order.projectNumber}</Link> · {order.brandName} · {order.mallName}</p><h2>{order.orderNumber}</h2><p>Scope: {order.scope}</p></div></div><span className={statusTone(order.status)}>{order.status.replace(/([a-z])([A-Z])/g, '$1 $2')}</span></section>
    <ProjectTabs projectId={order.projectId} active="Production" />
    <div className="detail-grid production-summary-grid">
      <section className="panel detail-panel"><div className="panel-heading"><div><p className="eyebrow">Production Order</p><h2>Order Summary</h2></div></div><dl className="detail-list"><div className="detail-item"><dt>Status</dt><dd>{order.status}</dd></div><div className="detail-item"><dt>Scope</dt><dd>{order.scope}</dd></div><div className="detail-item"><dt>Created</dt><dd>{formatDateTime(order.createdAt)}</dd></div><div className="detail-item"><dt>Last updated</dt><dd>{formatDateTime(order.updatedAt)}</dd></div></dl></section>
      <section className="panel detail-panel"><div className="panel-heading"><div><p className="eyebrow">Drawing Basis</p><h2>Production Drawings</h2></div></div><dl className="detail-list"><div className="detail-item"><dt>Initial Production Drawing Revision</dt><dd>{order.initialDrawingRevisionNumber} · {order.initialDrawingStage}</dd></div><div className="detail-item"><dt>Current Production Drawing Revision</dt><dd>{order.currentDrawingRevisionNumber} · {order.currentDrawingStage}</dd></div></dl><Link className="text-link" to={`/drawings?projectId=${encodeURIComponent(order.projectId)}`}>Open Project Drawings →</Link></section>
    </div>
    <section className="panel production-workshop-panel"><div className="panel-heading"><div><p className="eyebrow">Independent progress</p><h2>Workshop Matrix</h2><p className="section-note">Workshop progress can overlap. The independent Pre-assembly Inspection follows Workshop work.</p></div></div><div className="table-scroll" role="region" aria-label="Workshop progress records"><table className="data-table data-table--workshops"><thead><tr><th>Workshop</th><th>Progress Status</th><th>Recorded Rework</th></tr></thead><tbody>{workshopOrder.map((name) => { const item = progressByName.get(name); return <tr key={name}><td>{name}</td><td>{item ? <span className={statusTone(item.status)}>{item.status.replace(/([a-z])([A-Z])/g, '$1 $2')}</span> : <span className="muted-cell">No progress record</span>}</td><td>{item?.reworkHistory.length ?? 0}</td></tr> })}</tbody></table></div></section>
    {legacyPreassembly.length > 0 && <section className="panel"><div className="panel-heading"><div><p className="eyebrow">Historical data classification</p><h2>Pre-assembly Workshop Records</h2><p className="section-note">These records remain in their stored Workshop classification; they are not reinterpreted as Inspections.</p></div></div>{legacyPreassembly.map((item) => <WorkshopHistory key={item.progressId} item={item} />)}</section>}
    <section className="panel production-inspection-placeholder"><div className="panel-heading"><div><p className="eyebrow">Separate operational records</p><h2>Inspections & Final Production Approval</h2></div><span className="read-only-label">No inspection model/API</span></div><p>Pre-assembly Inspection, Quality Inspections, and Final Production Approval are distinct from Workshop progress. Their records are not yet represented by the current backend.</p></section>
  </div>
}

function WorkshopHistory({ item }: { item: WorkshopProgressRecord }) {
  return <div className="production-history-row"><strong>Stored Workshop progress: {item.status}</strong>{item.reworkHistory.length > 0 && <ul>{item.reworkHistory.map((record) => <li key={`${record.recordedAt}-${record.reason}`}>{record.reason} · {record.note || 'No note'} · {record.recordedByUserId} · {formatDateTime(record.recordedAt)}</li>)}</ul>}</div>
}
