import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { fetchWorkshopAssignees, postRecord } from '../../lib/api'
import { formatDateTime } from '../../lib/format'
import type { IdentityUser, ProductionOrderRecord, RegisterProject, WorkshopProgressRecord } from '../../types'
import { Badge, Load, useSave } from '../workflow/shared'
import { useIdentity } from '../identity/IdentityContext'
import WorkshopDetails from './WorkshopDetails'

const packing = 'Packing & Shipping'
export const preparationWorkshops = ['Carpentry', 'Painting', 'Glass', 'Metal', 'Electrical']
export const productionWorkshops = [...preparationWorkshops, packing]
const operatingSteps: Record<string, [string, string][]> = {
  NotStarted: [['begin', 'Start Work'], ['not-applicable', 'Mark Not Applicable']],
  InProgress: [['finish', 'Mark Completed'], ['block', 'Block']],
  Blocked: [['resume', 'Resume Work']],
  NotApplicable: [['applicable', 'Mark Applicable']],
}
const inspections = [
  { type: 'Preassembly', title: 'Pre-assembly Inspection', action: 'preassembly', grant: 'production.preassembly.inspect', qc: true },
  { type: 'FinalQuality', title: 'Assembly Quality Inspection', action: 'final-quality', grant: 'production.quality.final.inspect', qc: true },
] as const
const productionCompleted = {
  type: 'FinalApproval', title: 'Production completed', action: 'approve-final', grant: 'production.final.approve', qc: false,
} as const

type Operation = {
  action: string
  title: string
}

type WorkshopFields = { note?: FormDataEntryValue | null; reason?: FormDataEntryValue | null; assigneeId?: FormDataEntryValue | null }
type WorkshopEditorAction = 'assign-workshop' | 'rework'

function hasGrant(user: IdentityUser | null, project: RegisterProject, permission: string, qc = false) {
  if (!user) return false
  if (user.systemRoleCodes.includes('ADMIN')) return true
  return user.milestonePermissionCodes.includes(permission) && (user.systemRoleCodes.includes('MANAGER') ||
    (user.systemRoleCodes.includes('STAFF') && (qc ? project.hasQualityControlAssignment : project.hasFactoryAssignment)))
}

export default function ProductionOperations({ order, project, refresh, refreshing, summary }: {
  order: ProductionOrderRecord
  project: RegisterProject
  refresh: () => void
  refreshing: boolean
  summary: ReactNode
}) {
  const { user } = useIdentity()
  const [operation, setOperation] = useState<Operation | null>(null)
  const [expandedWorkshops, setExpandedWorkshops] = useState<string[]>([])
  const allWorkshopsExpanded = expandedWorkshops.length === preparationWorkshops.length
  const [workshopEditor, setWorkshopEditor] = useState<{ workshop: string; action: WorkshopEditorAction } | null>(null)
  const [progressNotes, setProgressNotes] = useState<Partial<Record<string, string>>>({})
  const { busy, save, message } = useSave()
  const detailId = useId()
  const active = order.status === 'InProduction'
  const open = active || order.status === 'Planned'
  const readiness = order.readiness
  const canAssign = open && hasGrant(user, project, 'production.workshop.assign')
  const canUpdateWorkshops = active && hasGrant(user, project, 'production.workshop.progress')
  const packingProgress = order.workshops.find(workshop => workshop.workshopName === packing)
  const packingStatus = packingProgress?.status === 'Completed' || packingProgress?.status === 'NotApplicable'
    ? packingProgress.status : 'Pending'
  const packingCompletion = packingStatus === 'Completed'
    ? packingProgress?.history?.find(change => change.newStatus === 'Completed') : undefined
  const milestoneHistory = order.milestones ?? []
  const pending = busy || refreshing
  const updatePath = '/projects/' + encodeURIComponent(order.projectId) + '/production/' + encodeURIComponent(order.id)

  function saveWorkshop(workshop: string, progress: WorkshopProgressRecord | undefined,
    action: string, fields: WorkshopFields, photos: File[] = []) {
    void save(async () => {
      if (photos.length > 0 && progress) {
        const maxFileBytes = 10 * 1024 * 1024
        const totalPhotoBytes = photos.reduce((total, photo) => total + photo.size, 0)
        if (photos.length > 5 || photos.some(photo => photo.size === 0 || photo.size > maxFileBytes) || totalPhotoBytes > 25 * 1024 * 1024) {
          throw new Error('Select up to 5 photos, up to 10 MB each and 25 MB total.')
        }
        const form = new FormData()
        form.append('reason', fields.reason ?? '')
        form.append('note', fields.note ?? '')
        form.append('updatedAt', order.updatedAt)
        photos.forEach(photo => form.append('photos', photo))
        await postRecord(`${updatePath}/workshops/${encodeURIComponent(progress.progressId)}/rework`, form)
      } else {
        await postRecord(updatePath, {
          action, workshopName: workshop, progressId: progress?.progressId, updatedAt: order.updatedAt, ...fields,
        })
      }
      setWorkshopEditor(editor => editor?.workshop === workshop ? null : editor)
      if (action !== 'assign-workshop' && action !== 'rework') {
        setProgressNotes(notes => ({ ...notes, [workshop]: undefined }))
      }
      refresh()
    })
  }

  function renderWorkshopRows(workshop: string) {
    const progress = order.workshops.find(item => item.workshopName === workshop)
    const owner = Boolean(user && progress?.responsibleUserId === user.id)
    const update = canUpdateWorkshops && owner
    const transitions = update ? operatingSteps[progress?.status ?? ''] ?? [] : []
    const canRework = update && ['InProgress', 'Blocked', 'Completed'].includes(progress?.status ?? '')
    const expanded = expandedWorkshops.includes(workshop)
    const panelId = `${detailId}-${preparationWorkshops.indexOf(workshop)}`
    const activeEditor = expanded && workshopEditor?.workshop === workshop ? workshopEditor.action : null
    const editor = (activeEditor === 'assign-workshop' && canAssign) || (activeEditor === 'rework' && canRework)
      ? activeEditor : null
    const toggle = () => {
      if (expanded && workshopEditor?.workshop === workshop) setWorkshopEditor(null)
      setExpandedWorkshops(openWorkshops => openWorkshops.includes(workshop)
        ? openWorkshops.filter(name => name !== workshop) : [...openWorkshops, workshop])
    }
    const edit = (action: WorkshopEditorAction) => {
      setExpandedWorkshops(openWorkshops => openWorkshops.includes(workshop) ? openWorkshops : [...openWorkshops, workshop])
      setWorkshopEditor(editor === action ? null : { workshop, action })
    }
    return <Fragment key={workshop}>
    <tr className="workshop-summary-row" onClick={event => {
      if (event.target instanceof Element && !event.target.closest('button, a')) toggle()
    }}>
      <th scope="row">
        <button className="workshop-disclosure" type="button" aria-expanded={expanded} aria-controls={panelId}
          onClick={toggle}>
          <span className="material-symbols-outlined" aria-hidden="true">{expanded ? 'expand_more' : 'chevron_right'}</span>
          {workshop}
        </button>
      </th>
      <td>{progress?.responsibleUserName ?? 'Unassigned'}</td>
      <td>
        <span aria-live="polite">{progress ? <Badge value={progress.status} /> : 'No progress recorded'}</span>
      </td>
      <td><div className="workshop-actions">
        {transitions.map(([action, title]) => <button key={action} type="button" disabled={pending}
          className="button button-secondary button-small"
          onClick={() => saveWorkshop(workshop, progress, action, { note: progressNotes[workshop] ?? null })}
        >{title}</button>)}
        {canRework && <button type="button" className="button button-secondary button-small" disabled={pending}
          aria-expanded={editor === 'rework'} aria-controls={panelId} onClick={() => edit('rework')}>Record Rework</button>}
        {canAssign && <button type="button" className="button button-secondary button-small" disabled={pending}
          aria-expanded={editor === 'assign-workshop'} aria-controls={panelId} onClick={() => edit('assign-workshop')}
        >{progress?.responsibleUserId ? 'Reassign' : 'Assign'}</button>}
      </div></td>
    </tr>
    <tr className="workshop-detail-row" id={panelId} hidden={!expanded}>
      <td colSpan={4}>{expanded && <>
        {editor && <WorkshopEditor action={editor} workshop={workshop} order={order} progress={progress}
          pending={pending} cancel={() => setWorkshopEditor(null)}
          submit={(fields, photos) => saveWorkshop(workshop, progress, editor, fields, photos)} />}
        {!editor && transitions.length > 0 && <div className="workshop-detail">
          <label className="field"><span>Note for next progress update (optional)</span>
            <textarea rows={2} value={progressNotes[workshop] ?? progress?.notes ?? ''} disabled={pending}
              onChange={event => {
                const note = event.target.value
                setProgressNotes(notes => ({ ...notes, [workshop]: note }))
              }} />
          </label>
        </div>}
        {progress ? <WorkshopDetails progress={progress} order={order} refresh={refresh} refreshing={pending}
          canEdit={open && owner && progress.status !== 'NotApplicable' && hasGrant(user, project, 'production.workshop.progress')} />
          : !editor && <p className="workshop-detail">Workshop details will be available once a progress record is created.</p>}
      </>}</td>
    </tr>
    </Fragment>
  }

  function renderMilestone(milestone: (typeof inspections)[number] | typeof productionCompleted) {
    const latest = milestoneHistory.find(item => item.type === milestone.type)
    const canRecord = order.status !== 'Cancelled' && hasGrant(user, project, milestone.grant, milestone.qc)
    let unavailable = latest ? 'Recorded' : ''
    let status = latest?.outcome ?? 'Pending'
    if (milestone.type === 'Preassembly') {
      if (latest?.outcome === 'Passed' && !readiness?.preassemblyPassed) status = 'Pending'
      unavailable = readiness?.preassemblyPassed ? 'Recorded'
        : !active ? 'Production must be in progress'
          : !readiness?.preassemblyReady ? 'Complete the applicable preparation workshops' : ''
    }
    if (milestone.type === 'FinalApproval') {
      if (latest || order.status === 'Completed') {
        status = 'Completed'
        unavailable = 'Recorded'
      } else if (!active) unavailable = 'Start production first.'
      else if (!readiness?.preassemblyPassed) unavailable = 'Pass Pre-assembly Inspection.'
      else if (!readiness.finalQualityCompleted) unavailable = 'Record Assembly Quality Inspection.'
      else if (!readiness.canApproveFinal) unavailable = 'Complete the applicable workshops, including Packing & Shipping.'
    }

    return <tr key={milestone.type}>
      <th scope="row">{milestone.title}</th>
      <td><Badge value={status} />{latest?.note && <div>{latest.note}</div>}</td>
      <td>{latest && status !== 'Pending' ? <>{latest.recordedByName} · {formatDateTime(latest.recordedAt)}</> : '—'}</td>
      <td>{canRecord && !unavailable ? <button className="button button-primary button-small" disabled={pending} onClick={() =>
        setOperation({ action: milestone.action, title: milestone.type === 'FinalApproval' ? 'Complete Production' : milestone.title })
      }>{milestone.type === 'FinalApproval' ? 'Complete Production' : 'Record'}</button> : unavailable === 'Recorded' ? '—' : unavailable || '—'}</td>
    </tr>
  }

  return <>
    <section className="panel production-workshop-panel">
      <div className="panel-heading">
        <h2>Workshop Progress</h2>
        <div className="workshop-actions workshop-toolbar">
          {summary}
          <button type="button" className="button button-secondary button-small"
            onClick={() => {
              setExpandedWorkshops(allWorkshopsExpanded ? [] : preparationWorkshops)
              if (allWorkshopsExpanded) setWorkshopEditor(null)
            }}>{allWorkshopsExpanded ? 'Collapse All' : 'Expand All'}</button>
        </div>
      </div>
      {message && <div className="workshop-detail">
        {message}
        <div><button type="button" className="button button-secondary button-small" disabled={pending}
          onClick={() => void save(async () => refresh())}>Reload Order</button></div>
      </div>}
      <div className="table-scroll" role="region" aria-label="Workshop Progress" tabIndex={0}>
        <table className="data-table data-table--workshops">
          <thead><tr><th>Workshop</th><th>Responsible User</th><th>Progress</th><th>Actions</th></tr></thead>
          <tbody>{preparationWorkshops.map(renderWorkshopRows)}</tbody>
        </table>
      </div>
    </section>
    <section className="panel production-workshop-panel">
      <div className="panel-heading"><h2 id={detailId + '-milestones'}>Production Milestones</h2></div>
      <div className="table-scroll" role="region" aria-labelledby={detailId + '-milestones'} tabIndex={0}>
        <table className="data-table data-table--workshops">
          <thead><tr><th>Milestone</th><th>Status</th><th>Recorded By</th><th>Action</th></tr></thead>
          <tbody>
            {inspections.map(renderMilestone)}
            <tr>
              <th scope="row">{packing}</th>
              <td><span aria-live="polite"><Badge value={packingStatus} /></span></td>
              <td>{packingCompletion ? <>{packingCompletion.changedBy} · {formatDateTime(packingCompletion.changedAt)}</> : '—'}</td>
              <td>{canUpdateWorkshops && packingStatus === 'Pending' ? (
                <button type="button" className="button button-primary button-small"
                  disabled={pending || !readiness?.preassemblyPassed}
                  title={!readiness?.preassemblyPassed ? 'Pass Pre-assembly Inspection first.' : undefined}
                  onClick={() => void save(async () => {
                    await postRecord(updatePath, { action: 'complete-packing', updatedAt: order.updatedAt })
                    refresh()
                  })}>Mark Completed</button>
              ) : '—'}</td>
            </tr>
            {renderMilestone(productionCompleted)}
          </tbody>
        </table>
      </div>
    </section>
    {operation && <OperationDialog operation={operation} order={order} close={() => setOperation(null)} refresh={refresh} />}
  </>
}

function WorkshopEditor({ action, workshop, order, progress, pending, cancel, submit }: {
  action: WorkshopEditorAction
  workshop: string
  order: ProductionOrderRecord
  progress?: WorkshopProgressRecord
  pending: boolean
  cancel: () => void
  submit: (fields: WorkshopFields, photos?: File[]) => void
}) {
  const [photos, setPhotos] = useState<File[]>([])
  const photosId = useId()
  const assigning = action === 'assign-workshop'
  const formLabel = assigning ? (progress?.responsibleUserId ? 'Reassign ' : 'Assign ') + workshop : 'Record ' + workshop + ' Rework'

  function renderForm(assignees?: { id: string; name: string }[]) {
    return <form className="workshop-detail" aria-label={formLabel} onSubmit={event => {
      event.preventDefault()
      const values = new FormData(event.currentTarget)
      if (assigning) submit({ assigneeId: values.get('assigneeId') })
      else submit({ reason: values.get('reason'), note: values.get('note') }, photos)
    }}>
      {assignees ? <label className="field"><span>Responsible User</span>
        <select name="assigneeId" defaultValue="" disabled={pending} required>
          <option value="" disabled>Select a user</option>
          {assignees.filter(user => user.id !== progress?.responsibleUserId)
            .map(user => <option value={user.id} key={user.id}>{user.name}</option>)}
        </select>
      </label> : <>
        <label className="field"><span>Reason</span>
          <select name="reason" defaultValue="" disabled={pending} required>
            <option value="" disabled>Select a reason</option>
            <option value="QualityIssue">Quality Issue</option><option value="DrawingChange">Drawing Change</option>
          </select>
        </label>
        <div className="field"><label htmlFor={photosId}>Rework Photos</label>
          <input id={photosId} aria-describedby={photosId + '-limits'} type="file" accept=".jpg,.jpeg,.png,.gif,.webp" multiple disabled={pending}
            onChange={event => setPhotos(Array.from(event.currentTarget.files ?? []))} />
          <small id={photosId + '-limits'}>Up to 5 photos, 10 MB each and 25 MB total.</small>
        </div>
        <label className="field"><span>Notes</span><textarea name="note" rows={2} disabled={pending} /></label>
      </>}
      <div className="workshop-actions">
        <button type="submit" className="button button-primary button-small" disabled={pending}>
          {assigning ? 'Save Assignment' : 'Save Rework'}
        </button>
        <button type="button" className="button button-secondary button-small" disabled={pending} onClick={cancel}>Cancel</button>
      </div>
    </form>
  }

  return assigning ? <Load load={signal => fetchWorkshopAssignees(order.projectId, order.id, signal)}>
    {assignees => renderForm(assignees)}
  </Load> : renderForm()
}

export function OperationDialog({ operation, order, close, refresh }: {
  operation: Operation
  order: ProductionOrderRecord
  close: () => void
  refresh: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { busy, save, message } = useSave()
  const preassembly = operation.action === 'preassembly'
  const submitLabel = operation.action === 'approve-final' ? 'Complete Production'
    : operation.action === 'start' ? 'Start Production' : 'Save'

  useEffect(() => { dialog.current?.showModal() }, [])

  return <dialog ref={dialog} onClose={close} onCancel={event => { if (busy) event.preventDefault() }} aria-labelledby="production-operation-title"
    className="production-operation-dialog">
    <form className="page-stack" onSubmit={event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      void save(async () => {
        const url = '/projects/' + encodeURIComponent(order.projectId) + '/production/' + encodeURIComponent(order.id)
        await postRecord(url, {
          action: operation.action,
          note: data.get('note'),
          outcome: data.get('outcome'),
          updatedAt: order.updatedAt,
        })
        close()
        refresh()
      })
    }}>
      <h2 id="production-operation-title">{operation.title}</h2>
      {preassembly && <>
        <label className="field"><span>Result</span>
          <select name="outcome" defaultValue="" required>
            <option value="" disabled>Select a result</option><option value="Passed">Passed</option><option value="Failed">Failed</option>
          </select>
        </label>
        <label className="field"><span>Notes</span><textarea name="note" rows={3} /></label>
      </>}
      {message}
      <div className="form-actions">
        <button type="button" className="button button-secondary" disabled={busy} onClick={close}>Cancel</button>
        {message && <button type="button" className="button button-secondary" disabled={busy} onClick={() => { close(); refresh() }}>Reload Order</button>}
        <button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
      </div>
    </form>
  </dialog>
}
