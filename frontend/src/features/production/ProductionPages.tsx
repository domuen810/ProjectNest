import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import ProjectTabs, { projectLinks } from '../../components/ProjectTabs'
import PageHeading from '../../components/PageHeading'
import { TableText, WorkspaceTable, workspacePageSize, type WorkspaceColumn } from '../../components/WorkspaceTable'
import { fetchDrawingRevision, fetchProductionOrder, fetchProductionOrders, fetchRegister, postRecord } from '../../lib/api'
import { formatDate } from '../../lib/format'
import type { DrawingRevisionRecord, IdentityUser, ProductionOrderRecord, RegisterProject } from '../../types'
import { DrawingRevisionFiles, missingProductionDrawingFormats } from '../drawings/DrawingPages'
import { useIdentity } from '../identity/IdentityContext'
import ProductionOperations, { OperationDialog, preparationWorkshops, productionWorkshops } from './ProductionOperations'
import { Badge, can, label, Load, loadProject, productionRegisterPath, revisionUrl, useSave } from '../workflow/shared'

const orderPermission = 'production.order.create'
const drawingFor = (project: RegisterProject) => project.currentDrawings.find(drawing => drawing.stage === 'ProductionOrder')
const orderUrl = (orderId: string) => '/production/' + encodeURIComponent(orderId)
const createUrl = (projectId: string) => '/production/new?' + new URLSearchParams({ projectId })
const orderColumns = [
  ['Proj. No.', 'project-id'], ['Order No.', 'order-id'], ['Status', 'progress'],
  ['Current Drawing', 'revision'], ['Workshops', 'category'], ['Last Updated', 'date'],
] as const satisfies readonly WorkspaceColumn[]

function canManageOrders(user: IdentityUser | null) {
  return Boolean(user && (user.permissions.includes('production.manage') || user.permissions.includes('production.manage-assigned')) &&
    (user.systemRoleCodes.includes('ADMIN') || user.milestonePermissionCodes.includes(orderPermission)))
}

function countBlocked(order: ProductionOrderRecord) {
  return order.workshops.filter(workshop => productionWorkshops.includes(workshop.workshopName) && workshop.status === 'Blocked').length
}

function WorkshopSummary({ order, workshopNames = productionWorkshops }: { order: ProductionOrderRecord; workshopNames?: string[] }) {
  const workshops = order.workshops.filter(workshop => workshopNames.includes(workshop.workshopName))
  const applicable = workshopNames.length - workshops.filter(workshop => workshop.status === 'NotApplicable').length
  const completed = workshops.filter(workshop => workshop.status === 'Completed').length
  const blocked = workshops.filter(workshop => workshop.status === 'Blocked').length
  const summary = `${completed} of ${applicable} completed`
  return <span className="production-workshop-summary" title={summary + (blocked ? ` · ${blocked} blocked` : '')}>{summary}
    {blocked > 0 && <span className="production-blocked"> · {blocked} blocked</span>}
  </span>
}

function currentWorkshopNames(order: ProductionOrderRecord) {
  if (order.status !== 'Planned' && order.status !== 'InProduction') return []

  const inProgress = productionWorkshops.filter(name =>
    order.workshops.some(workshop => workshop.workshopName === name && workshop.status === 'InProgress'))
  if (inProgress.length > 0) return inProgress

  const nextWorkshop = productionWorkshops.find(name =>
    order.workshops.some(workshop => workshop.workshopName === name && workshop.status === 'NotStarted'))
  return nextWorkshop ? [nextWorkshop] : []
}

function displayedOrderStatuses(order: ProductionOrderRecord) {
  return order.status === 'Completed' ? ['Completed'] : currentWorkshopNames(order)
}

function ProductionOrderStatus({ order }: { order: ProductionOrderRecord }) {
  const statuses = displayedOrderStatuses(order)
  if (statuses.length === 0) return null

  return <span className="production-order-statuses" title={statuses.join(', ')}>
    {statuses.map(status => <Badge key={status} value={status} />)}
  </span>
}

const filters = [
  { key: 'status', title: 'Order Status', allLabel: 'All Order Statuses', values: (o: ProductionOrderRecord) => [o.status, ...currentWorkshopNames(o)] },
  { key: 'brand', title: 'Brand', allLabel: 'All Brands', values: (o: ProductionOrderRecord) => [o.brandName] },
  { key: 'mall', title: 'Mall', allLabel: 'All Malls', values: (o: ProductionOrderRecord) => [o.mallName] },
  { key: 'project', title: 'Project', allLabel: 'All Projects', values: (o: ProductionOrderRecord) => [o.projectNumber] },
  { key: 'revision', title: 'Current Drawing Revision', allLabel: 'All Drawing Revisions', values: (o: ProductionOrderRecord) => [o.currentDrawingRevisionNumber] },
  { key: 'workshop', title: 'Workshop', allLabel: 'All Workshops', values: (o: ProductionOrderRecord) => o.workshops.map(w => w.workshopName) },
  { key: 'workshopStatus', title: 'Workshop Status', allLabel: 'All Workshop Statuses', values: (o: ProductionOrderRecord) => o.workshops.map(w => w.status) },
] as const

const sorting = {
  updated: (a: ProductionOrderRecord, b: ProductionOrderRecord) => b.updatedAt.localeCompare(a.updatedAt),
  project: (a: ProductionOrderRecord, b: ProductionOrderRecord) => a.projectNumber.localeCompare(b.projectNumber),
  order: (a: ProductionOrderRecord, b: ProductionOrderRecord) => a.orderNumber.localeCompare(b.orderNumber),
  status: (a: ProductionOrderRecord, b: ProductionOrderRecord) =>
    displayedOrderStatuses(a).join(', ').localeCompare(displayedOrderStatuses(b).join(', ')),
  blocked: (a: ProductionOrderRecord, b: ProductionOrderRecord) => countBlocked(b) - countBlocked(a),
}

function filterValueLabel(key: typeof filters[number]['key'], value: string) {
  if (key === 'status' && value === 'InProduction') return 'Active Orders'
  return key === 'status' || key === 'workshopStatus' ? label(value) : value
}

export function ProductionRegisterPage() {
  const [params] = useSearchParams()
  const projectId = params.get('projectId')
  return projectId ? <ProjectProductionPage projectId={projectId} /> : (
    <Load load={signal => fetchProductionOrders(undefined, signal)}>
      {orders => <ProductionRegister orders={orders} />}
    </Load>
  )
}

function ProductionRegister({ orders }: { orders: ProductionOrderRecord[] }) {
  const [params, setParams] = useSearchParams()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const { user } = useIdentity()
  const { search } = useLocation()
  const returnState = { productionRegister: '/production' + search }
  const query = (params.get('q') ?? '').trim().toLocaleLowerCase()
  const workshopName = params.get('workshop')
  const workshopStatus = params.get('workshopStatus')
  const sort = params.get('sort') ?? ''
  const sortOrders = Object.hasOwn(sorting, sort) ? sorting[sort as keyof typeof sorting] : sorting.updated
  const filtered = orders.filter(order =>
    [order.projectNumber, order.orderNumber, order.brandName, order.mallName, order.scope]
      .some(value => value.toLocaleLowerCase().includes(query)) &&
    filters.every(({ key, values }) => {
      const choice = params.get(key)
      return !choice || key === 'workshop' || key === 'workshopStatus' || values(order).includes(choice)
    }) &&
    ((!workshopName && !workshopStatus) || order.workshops.some(workshop =>
      (!workshopName || workshop.workshopName === workshopName) && (!workshopStatus || workshop.status === workshopStatus))))
    .sort(sortOrders)
  const pageCount = Math.max(1, Math.ceil(filtered.length / workspacePageSize))
  const page = Math.min(pageCount, Math.max(1, Math.floor(Number(params.get('page'))) || 1))
  const start = (page - 1) * workspacePageSize
  const visible = filtered.slice(start, start + workspacePageSize)
  const selectedFilters = filters.flatMap(filter => {
    const value = params.get(filter.key)
    return value ? [{ ...filter, value: filterValueLabel(filter.key, value) }] : []
  })

  function update(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (key !== 'page') next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  return <div className="page-stack">
    <PageHeading title="Production Orders" count={filtered.length} actions={canManageOrders(user) &&
      <Link className="button button-primary" to="/production/new" state={returnState}>
        <span className="material-symbols-outlined" aria-hidden="true">add</span>Create Production Order
      </Link>} />
    <section className="panel production-register-panel production-register-search workspace-register-card" aria-label="Search and filters">
      <div className="production-register-toolbar">
        <label className="search-field">
          <span className="visually-hidden">Search Production Orders</span>
          <span className="material-symbols-outlined" aria-hidden="true">search</span>
          <input type="search" placeholder="Search order, project, brand or mall" value={params.get('q') ?? ''}
            onChange={event => update('q', event.target.value)} />
        </label>
        <button type="button" className="button button-secondary" aria-expanded={filtersOpen} aria-controls="production-filters"
          onClick={() => setFiltersOpen(open => !open)}>
          <span className="material-symbols-outlined" aria-hidden="true">tune</span>
          Filters{selectedFilters.length ? ` (${selectedFilters.length})` : ''}
        </button>
      </div>
      <div id="production-filters" hidden={!filtersOpen}>
        <div className="production-register-filters">
          <label className="field"><span>Sort by</span>
            <select value={sort || 'updated'} onChange={event => update('sort', event.target.value)}>
              <option value="updated">Last Updated</option>
              <option value="project">Project Number</option>
              <option value="order">Order Number</option>
              <option value="status">Order Status</option>
              <option value="blocked">Blocked Workshops</option>
            </select>
          </label>
          {filters.map(({ key, title, allLabel, values }) =>
            <label className="field" key={key}><span>{title}</span>
              <select value={params.get(key) ?? ''} onChange={event => update(key, event.target.value)}>
                <option value="">{allLabel}</option>
                {[...new Set(orders.flatMap(values))].sort().map(value =>
                  <option key={value} value={value}>{filterValueLabel(key, value)}</option>)}
              </select>
            </label>)}
        </div>
      </div>
      {selectedFilters.length > 0 && <div className="production-filter-chips" aria-label="Active filters">
        {selectedFilters.map(({ key, title, value }) => <button type="button" key={key} className="button button-secondary button-small"
          aria-label={`Remove ${title} filter ${value}`} onClick={() => update(key, '')}>{value} ×</button>)}
        <button type="button" className="button button-secondary button-small" onClick={() => {
          const next = new URLSearchParams(params)
          filters.forEach(({ key }) => next.delete(key))
          next.delete('page')
          setParams(next, { replace: true })
        }}>Clear filters</button>
      </div>}
    </section>
    <section className="panel production-register-panel workspace-list-card">
      {filtered.length === 0 ? <div className="empty-state">
        <h2>{orders.length ? 'No orders match these filters' : 'No Production Orders recorded'}</h2>
        {orders.length > 0 && query && <button className="button button-secondary" onClick={() => update('q', '')}>Clear search</button>}
      </div> : <>
        <WorkspaceTable label="Production Orders register" columns={orderColumns}>
            {visible.map(order => <tr key={order.id}>
              <td className="workspace-list-regular"><Link className="table-primary-link" to={projectLinks(order.projectId).Overview} aria-label={order.projectNumber}>
                <TableText value={order.projectNumber} identifier />
              </Link>
                <small className="production-cell-note" title={`${order.brandName} · ${order.mallName}`}>{order.brandName} · {order.mallName}</small></td>
              <td className="workspace-list-regular"><Link className="table-primary-link" to={orderUrl(order.id)} state={returnState} aria-label={order.orderNumber}>
                <TableText value={order.orderNumber} identifier />
              </Link></td>
              <td><ProductionOrderStatus order={order} /></td><td><TableText value={`Rev. ${order.currentDrawingRevisionNumber}`} /></td>
              <td><WorkshopSummary order={order} /></td>
              <td>{formatDate(order.updatedAt)}</td>
            </tr>)}
        </WorkspaceTable>
        <div className="workspace-list-footer projects-pagination">
          <span role="status">Showing {visible.length} of {filtered.length}</span>
          <nav aria-label="Production order pages">
            <button className="button button-secondary button-small" type="button" aria-label="Previous"
              disabled={page <= 1} onClick={() => update('page', String(page - 1))}>
              <span className="material-symbols-outlined pagination-arrow" aria-hidden="true">chevron_left</span>
            </button>
            <button className="button button-secondary button-small" type="button" aria-label="Next"
              disabled={page >= pageCount} onClick={() => update('page', String(page + 1))}>
              <span className="material-symbols-outlined pagination-arrow" aria-hidden="true">chevron_right</span>
            </button>
          </nav>
        </div>
      </>}
    </section>
  </div>
}

function ProjectProductionPage({ projectId }: { projectId: string }) {
  return <Load key={projectId} keepDataOnRefresh load={async signal => {
    const [project, orders] = await Promise.all([loadProject(projectId, signal), fetchProductionOrders(projectId, signal)])
    if (orders.length > 1) throw new Error('This project has multiple existing orders. Open the individual records in the Production Register.')
    const order = orders[0]
    const currentDrawing = order ? await fetchDrawingRevision(order.currentDrawingRevisionId, signal) : null
    return { project, order, currentDrawing }
  }}>
    {({ project, order, currentDrawing }, refresh, refreshing) => order
      ? <ProductionOrderDetail project={project} order={order} current={currentDrawing} refresh={refresh} refreshing={refreshing} />
      : <ProjectWithoutOrder project={project} />}
  </Load>
}

function ProjectWithoutOrder({ project }: { project: RegisterProject }) {
  const { user } = useIdentity()
  const { state } = useLocation()
  const eligible = can(user, project, 'production', orderPermission) && project.approval && drawingFor(project)?.hasProductionFiles
  return <div className="page-stack">
    <ProjectTabs project={project} projectId={project.id} active="Production" />
    <section className="panel production-order-panel">

      <PageHeading title="No Production Order" actions={eligible &&
        <Link className="button button-primary" to={createUrl(project.id)} state={state}>
          <span className="material-symbols-outlined" aria-hidden="true">add</span>Create Production Order
        </Link>} />
      <OrderPrerequisites project={project} />
    </section>
  </div>
}

function OrderPrerequisites({ project }: { project: RegisterProject }) {
  const { user } = useIdentity()
  const drawing = drawingFor(project)
  const drawingPage = projectLinks(project.id).Drawings
  return <dl className="detail-list">
    <div className="detail-item"><dt>Design Approval</dt><dd>{project.approval
      ? `Approved · Initial Design ${project.approval.revisionNumber}`
      : <Link className="text-link" to={drawingPage}>Approve the current Initial Design</Link>}</dd></div>
    <div className="detail-item"><dt>Current Production Drawing</dt><dd>{drawing
      ? <><Link className="text-link" to={drawingPage + '#drawing-' + drawing.id}>Revision {drawing.revisionNumber}</Link>
        {!drawing.hasProductionFiles && <p>Both a PDF and a DWG file are required. {can(user, project, 'drawings') &&
          <Link className="text-link" to={revisionUrl(project.id, 'ProductionOrder')}>Upload a complete revision</Link>}</p>}</>
      : <Link className="text-link" to={drawingPage}>Add a production drawing</Link>}</dd></div>
  </dl>
}

export function CreateProductionOrderPage() {
  const { user } = useIdentity()
  const [params] = useSearchParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const projectId = params.get('projectId')
  if (!canManageOrders(user)) return <p role="alert">You do not have permission to create a Production Order.</p>
  if (projectId) return <Load key={projectId} load={signal => loadProject(projectId, signal)}>
    {project => <CreateOrderForm project={project} />}
  </Load>

  return <Load load={signal => fetchRegister(undefined, signal)}>{projects => {
    const eligible = projects.filter(project => can(user, project, 'production', orderPermission) && !project.hasProductionOrder &&
      project.approval && drawingFor(project)?.hasProductionFiles)
    return <div className="page-stack">
      <PageHeading eyebrow="Work / Production" title="Create Production Order" />
      <form className="form-card" onSubmit={event => {
        event.preventDefault()
        const selected = String(new FormData(event.currentTarget).get('project') ?? '')
        if (selected) navigate(createUrl(selected), { state })
      }}>
        <section className="form-section">
          {eligible.length ? <label className="field"><span>Project</span>
            <select name="project" required defaultValue="">
              <option value="" disabled>Select Project</option>
              {eligible.map(project => <option key={project.id} value={project.id}>
                {project.projectNumber} · {project.brandNameSnapshot} · {project.mallNameSnapshot}
              </option>)}
            </select>
          </label> : <p>No eligible projects. Creation requires Design Approval, a current production drawing with PDF and DWG files, and a project without an order.</p>}
        </section>
        <div className="form-actions">
          <Link className="button button-secondary" to={productionRegisterPath(state?.productionRegister)}>Cancel</Link>
          {eligible.length > 0 && <button className="button button-primary">Continue</button>}
        </div>
      </form>
    </div>
  }}</Load>
}

function CreateOrderForm({ project }: { project: RegisterProject }) {
  const { user } = useIdentity()
  const { state } = useLocation()
  const navigate = useNavigate()
  const { busy, save, message } = useSave()
  const drawing = drawingFor(project)
  const returnPath = projectLinks(project.id).Production
  const allowed = can(user, project, 'production', orderPermission)
  const ready = allowed && !project.hasProductionOrder && project.approval && drawing?.hasProductionFiles

  return <div className="page-stack">
    <ProjectTabs project={project} projectId={project.id} active="Production" />
    <section className="panel production-order-panel">

      <PageHeading title="Create Production Order" />
      {!ready && <OrderPrerequisites project={project} />}
      {project.hasProductionOrder && <Link className="text-link" to={returnPath}>Open the existing Production Order</Link>}
      {!allowed && <p role="alert">You do not have permission to create an order for this project.</p>}
      {ready && <form className="page-stack" onSubmit={event => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        void save(async () => {
          const order = await postRecord(`/projects/${encodeURIComponent(project.id)}/production`, {
            scope: String(form.get('scope') ?? ''),
            revisionId: drawing.id,
          })
          navigate(orderUrl(order.id), { replace: true, state })
        })
      }}>
        <label className="field"><span>Scope</span><textarea name="scope" rows={4} required /></label>
        <OrderPrerequisites project={project} />
        {message}
        <div className="form-actions">
          <Link className="button button-secondary" to={returnPath} state={state}>Cancel</Link>
          <button className="button button-primary" disabled={busy}>{busy ? 'Creating…' : 'Create Production Order'}</button>
        </div>
      </form>}
    </section>
  </div>
}

export function ProductionOrderDetailPage() {
  const { orderId = '' } = useParams()
  return <Load key={orderId} keepDataOnRefresh load={async signal => {
    const order = await fetchProductionOrder(orderId, signal)
    const [project, current] = await Promise.all([
      loadProject(order.projectId, signal), fetchDrawingRevision(order.currentDrawingRevisionId, signal),
    ])
    return { order, project, current }
  }}>
    {({ order, project, current }, refresh, refreshing) =>
      <ProductionOrderDetail order={order} project={project} current={current} refresh={refresh} refreshing={refreshing} />}
  </Load>
}

function ProductionOrderDetail({ order, project, current, refresh, refreshing }: {
  order: ProductionOrderRecord
  project: RegisterProject
  current: DrawingRevisionRecord | null
  refresh: () => void
  refreshing: boolean
}) {
  const { user } = useIdentity()
  const [starting, setStarting] = useState(false)
  const actionsHovered = useRef(false)
  const confirmation = useRef<HTMLDialogElement>(null)
  const { busy, save, message } = useSave()
  const latest = drawingFor(project)
  const available = latest && latest.id !== order.currentDrawingRevisionId ? latest : null
  const open = ['Planned', 'InProduction'].includes(order.status)
  const canAdopt = Boolean(available?.hasProductionFiles && open &&
    can(user, project, 'production', orderPermission))
  const canStart = order.status === 'Planned' && Boolean(user?.permissions.includes('production.manage') ||
    (user && project.responsibleDesignerId === user.id && user.permissions.includes('production.manage-assigned')))
  const projectDrawings = projectLinks(project.id).Drawings
  const missingFormats = missingProductionDrawingFormats(current?.files.map(file => file.fileName) ?? [])

  return <div className="page-stack">
    <ProjectTabs project={project} projectId={project.id} active="Production" />
    <section className="panel detail-panel production-order-panel">
      <div className="production-order-header">
        <div className="production-order-identity">

          <div className="production-order-title">
            <h1 className="workspace-record-title">{order.orderNumber}</h1>
            <ProductionOrderStatus order={order} />
            {(canStart || canAdopt) && <details className="production-actions" data-dismiss-on-outside
              onMouseEnter={event => {
                actionsHovered.current = !event.currentTarget.open
                event.currentTarget.open = true
              }}
              onMouseLeave={event => {
                if (actionsHovered.current) event.currentTarget.open = false
                actionsHovered.current = false
              }}
              onKeyDown={event => {
                if (event.key === 'Escape' && event.currentTarget.open) {
                  event.stopPropagation()
                  event.currentTarget.open = false
                  event.currentTarget.querySelector('summary')?.focus()
                }
              }}>
              <summary className="button button-secondary button-small" onClick={event => {
                if (!actionsHovered.current || !event.currentTarget.closest('details')?.open) return
                event.preventDefault()
                actionsHovered.current = false
              }}>Actions <span aria-hidden="true">▾</span></summary>
              <div className="production-action-list">
                {canStart && <button className="button button-secondary button-small" disabled={refreshing} onClick={event => {
                  event.currentTarget.closest('details')?.removeAttribute('open')
                  setStarting(true)
                }}>Start Production</button>}
                {canAdopt && <button className="button button-secondary button-small" disabled={busy || refreshing} onClick={event => {
                  event.currentTarget.closest('details')?.removeAttribute('open')
                  confirmation.current?.showModal()
                }}>Adopt Current Project Drawing</button>}
              </div>
            </details>}
          </div>
        </div>
      </div>
      <div className="production-current-drawing">
        <div className="production-drawing-heading">
          <h2>Current Production Drawing</h2>
          <Link className="text-link" to={projectDrawings + '#drawing-' + order.currentDrawingRevisionId}>Revision {order.currentDrawingRevisionNumber}</Link>
        </div>
        {current?.files.length ? <DrawingRevisionFiles revision={current} /> : <p>No drawing files uploaded.</p>}
        {missingFormats.length > 0 && <p className="production-new-revision">
          Missing {missingFormats.join(' and ')} drawing {missingFormats.length === 1 ? 'file' : 'files'}.{' '}
          {open && !available?.hasProductionFiles && can(user, project, 'drawings') &&
            <Link className="text-link" to={revisionUrl(project.id, 'ProductionOrder')}>Upload a complete revision</Link>}
        </p>}
        {available && <p className="production-new-revision">
          Project revision <Link className="text-link" to={projectDrawings + '#drawing-' + available.id}>{available.revisionNumber}</Link>
          {available.hasProductionFiles ? ' is available.' : ' requires both a PDF and a DWG file before it can be adopted.'}
        </p>}
      </div>
      {message}
      {message && <button className="button button-secondary" onClick={refresh}>Reload Order</button>}
      {canAdopt && available && <dialog ref={confirmation} className="production-operation-dialog"
        aria-labelledby="adopt-drawing-title">
        <form className="page-stack" method="dialog" onSubmit={event => {
          event.preventDefault()
          confirmation.current?.close()
          void save(async () => {
            await postRecord(`/projects/${encodeURIComponent(project.id)}/production/${encodeURIComponent(order.id)}`, {
              action: 'adopt',
              revisionId: available.id,
              updatedAt: order.updatedAt,
            })
            refresh()
          })
        }}>
          <h2 id="adopt-drawing-title">Adopt revision {available.revisionNumber}?</h2>
          <p>The order will use this revision as its current drawing basis.</p>
          <div className="form-actions">
            <button type="button" className="button button-secondary" onClick={() => confirmation.current?.close()}>Cancel</button>
            <button className="button button-primary" disabled={busy}>Adopt Revision</button>
          </div>
        </form>
      </dialog>}
    </section>
    {starting && <OperationDialog operation={{ action: 'start', title: 'Start Production' }} order={order}
      close={() => setStarting(false)} refresh={refresh} />}
    <ProductionOperations key={order.id} order={order} project={project} refresh={refresh}
      refreshing={refreshing} summary={<WorkshopSummary order={order} workshopNames={preparationWorkshops} />} />
  </div>
}
