import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getApiErrorMessages, getErrorMessage } from '../../lib/api'
import { formatDateTime } from '../../lib/format'
import type { Project } from '../../types'

const stages = { Engineering: 'Engineering', Factory: 'Factory', QualityControl: 'Quality Control' }
type Assignment = { id: string; stage: keyof typeof stages; userId: string; name: string | null }
type Staff = { id: string; name: string; email: string }
type Workspace = {
  responsibleDesignerName: string | null
  workshops: { orderNumber: string; name: string; ownerId: string | null; owner: string | null }[]
  surveyPersonnel: string[]
  assignments: Assignment[]
  history: { event: string; detail: string; at: string; actor: string | null }[]
}
type Operation = { type: 'assign' } | { type: 'end'; assignment: Assignment } |
  { type: 'status'; action: string }

async function read<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error((await getApiErrorMessages(response)).join(' '))
  return response.json()
}

function WorkspaceDialog({ project, operation, close, refresh }: {
  project: Project
  operation: Operation
  close: () => void
  refresh: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [staff, setStaff] = useState<Staff[]>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const base = '/api/projects/' + encodeURIComponent(project.id)
  const action = operation.type === 'status' ? operation.action : ''
  const title = operation.type === 'assign' ? 'Assign Staff' : operation.type === 'end' ? 'End Stage Assignment'
    : action.charAt(0).toUpperCase() + action.slice(1) + ' Project'
  useEffect(() => {
    const panel = dialog.current!
    panel.showModal()
    const controller = new AbortController()
    if (operation.type === 'assign') {
      read<Staff[]>(base + '/stage-assignees', controller.signal).then(setStaff)
        .catch(reason => { if (!controller.signal.aborted) setError(getErrorMessage(reason)) })
    }
    return () => { controller.abort(); panel.close() }
  }, [base, operation.type])

  async function submit(form: HTMLFormElement) {
    if (busy || (operation.type === 'assign' && !staff?.length)) return
    const fields = new FormData(form)
    let path = '/stage-assignments'
    let data: object = Object.fromEntries(fields)
    if (operation.type === 'end') path += '/' + encodeURIComponent(operation.assignment.id) + '/end'
    if (operation.type === 'status') {
      path = '/status'
      data = { action, reason: String(fields.get('reason') ?? '').trim() || null, updatedAt: project.updatedAt }
    }
    setBusy(true)
    setError('')
    try {
      const token = await read<{ requestToken: string }>('/api/projects/workspace-token')
      const response = await fetch(base + path, {
        method: 'POST', headers: { 'Content-Type': 'application/json', RequestVerificationToken: token.requestToken },
        body: JSON.stringify(data),
      })
      if (!response.ok) throw new Error((await getApiErrorMessages(response)).join(' '))
      refresh()
    } catch (reason) {
      setError(getErrorMessage(reason))
      setBusy(false)
    }
  }
  return <dialog ref={dialog} className="directory-dialog" aria-labelledby="workspace-dialog-heading"
    onCancel={event => { event.preventDefault(); if (!busy) close() }}>
    <form onSubmit={event => { event.preventDefault(); void submit(event.currentTarget) }}>
      <h3 id="workspace-dialog-heading">{title}</h3>
      {operation.type === 'status' && <p>{project.projectNumber}</p>}
      {['cancel', 'pause'].includes(action) && <label>Reason<input name="reason" required /></label>}
      {operation.type === 'end' && <p>{operation.assignment.name} · {stages[operation.assignment.stage]}</p>}
      {operation.type === 'assign' && <>
        {!staff && !error && <p role="status">Loading…</p>}
        {staff?.length === 0 && <p>No active staff accounts are available.</p>}
        {!!staff?.length && <>
          <label>Stage<select required name="stage"><option value="">Select stage</option>
            {Object.entries(stages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>Staff member<select required name="userId"><option value="">Select staff</option>
            {staff.map(user => <option key={user.id} value={user.id}>{user.name} · {user.email}</option>)}</select></label>
        </>}
      </>}
      {error && <p role="alert">{error}</p>}
      <footer><button type="button" disabled={busy} onClick={close}>Cancel</button>
        {(operation.type !== 'assign' || !!staff?.length) && <button type="submit" disabled={busy}>
          {operation.type === 'assign' ? 'Assign' : operation.type === 'end' ? 'End assignment' : title}
        </button>}
      </footer>
    </form>
  </dialog>
}

export default function ProjectWorkspacePanel({ project, manage, refresh, children }: {
  children: ReactNode
  project: Project; manage: boolean; refresh: () => void
}) {
  const [workspace, setWorkspace] = useState<Workspace>()
  const [error, setError] = useState('')
  const [operation, setOperation] = useState<Operation>()
  useEffect(() => {
    const controller = new AbortController()
    read<Workspace>('/api/projects/' + encodeURIComponent(project.id) + '/workspace', controller.signal)
      .then(value => { if (!controller.signal.aborted) setWorkspace(value) })
      .catch(reason => { if (!controller.signal.aborted) setError(getErrorMessage(reason)) })
    return () => controller.abort()
  }, [project.id])
  if (error) return <><KeyFacts project={project} /><div role="alert">{error} <button onClick={refresh}>Retry</button></div>{children}</>
  if (!workspace) return <><KeyFacts project={project} /><p role="status">Loading project assignments…</p>{children}</>
  const { workshops, assignments, history, surveyPersonnel } = workspace
  const multiple = new Set(workshops.map(w => w.orderNumber)).size > 1
  const actions = [['pause', 'complete', 'cancel'], ['resume', 'cancel']][project.status] ?? []
  const people = [
    ['Surveys', surveyPersonnel?.join(', ')],
    ['Design', workspace.responsibleDesignerName],
    ...workshops.map(w => [multiple ? w.orderNumber + ' · ' + w.name : w.name, w.owner]),
    ['Quality Control · Members', assignments.filter(a => a.stage === 'QualityControl').map(a => a.name).join(', ')],
  ]
  return <>
    {manage && <div className="overview-actions">
      <Link to={'/projects/new?edit=' + encodeURIComponent(project.id)} className="button button-secondary">Edit Project</Link>
      {actions.map(action => <button key={action} className="button button-secondary"
        onClick={() => setOperation({ type: 'status', action })}>{action.charAt(0).toUpperCase() + action.slice(1)} Project</button>)}
    </div>}
    <KeyFacts project={project} designer={workspace.responsibleDesignerName} />
    <section className="overview-card">
      <div className="overview-team-heading">
        <h2>Stage Assignments</h2>
        {manage && <button className="button button-secondary" onClick={() => setOperation({ type: 'assign' })}>Assign Staff</button>}
      </div>
      <dl className="project-stage-people">{people.map(([label, name], index) =>
        <div key={index}><dt>{label}</dt><dd>{name || 'Unassigned'}</dd></div>)}</dl>
      {manage && <details><summary>Manage Staff</summary>
        {!assignments.length && <p>No stage assignments yet.</p>}
        {assignments.map(item => {
          const owned = workshops.filter(w => w.ownerId === item.userId).map(w => w.name)
          const role = item.stage === 'Factory' ? owned.join(', ') || 'Production team' : stages[item.stage]
          return <div className="panel-heading" key={item.id}><span>{role} · {item.name}</span>
            <button className="button button-secondary" onClick={() => setOperation({ type: 'end', assignment: item })}>End assignment</button>
          </div>
        })}
      </details>}
    </section>
    {children}
    <section className="overview-card">
      <h2>Business History</h2>
      <ol className="project-business-log" tabIndex={0} aria-label="Business History">
        {history.map((item, index) => <li key={index}><strong>{item.event}</strong><span>{item.detail}</span>
          <span>{item.actor || '—'} · {formatDateTime(item.at)}</span></li>)}
        {!history.length && <li>No project changes recorded yet.</li>}
      </ol>
    </section>
    {manage && operation && <WorkspaceDialog operation={operation} project={project} close={() => setOperation(undefined)} refresh={refresh} />}
  </>
}

function KeyFacts({ project, designer }: { project: Project; designer?: string | null }) {
  const area = (value?: number | null) => value == null ? '—' : value + ' m²'
  const contact = (owner: 'brand' | 'mall') => [
    project[`${owner}ContactName`], project[`${owner}ContactPosition`],
    project[`${owner}ContactPhone`], project[`${owner}ContactEmail`],
  ].filter(Boolean).join(' · ')
  const facts = [
    ['Nature', ['New', 'Renovation'][project.projectNature]],
    ['Category', ['Permanent Counter', 'Independent Beauty Room'][project.projectCategory]],
    ['Opening Date', project.openingDate],
    ['Floor', project.floor],
    ['Shop Number', project.shopNumber],
    ['Initial / Measured Area', area(project.initialArea) + ' / ' + area(project.measuredArea)],
    ['Counter Type', ['Full Island', 'Half Island', 'Combined Counter', 'Wall Counter'][project.counterType ?? -1]],
    ['Brand Contact', contact('brand')],
    ['Mall Contact', contact('mall')],
    ['Responsible Designer', designer || project.responsibleDesignerName || 'Unassigned'],
    ['Payment Allocation', `Brand ${project.brandPaymentPercentage}% · Mall ${project.mallPaymentPercentage}%`],
    ['Temporary Counter', project.requiresTemporaryCounter ? project.temporaryCounterNotes || 'Required' : 'No'],
    ['Existing Counter Removal', project.requiresExistingCounterRemoval ? project.existingCounterRemovalReason || 'Required' : 'No'],
    ['Initial Requirements', project.initialRequirements],
  ]
  return <section className="overview-card" id="overview">
    <h2>Key Facts</h2>
    <dl className="overview-facts">{facts.map(([label, value]) =>
      <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
  </section>
}
