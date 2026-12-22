import { projectLinks } from '../../components/ProjectTabs'
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import PageHeading from '../../components/PageHeading'
import FileName from '../../components/FileName'
import { createDrawingRevision, fetchDesignApprovals, fetchDrawingRevisions, getErrorMessage, postRecord } from '../../lib/api'
import { formatDateTime } from '../../lib/format'
import type { DesignApprovalRecord, DrawingRevisionRecord, RegisterProject } from '../../types'
import { useIdentity } from '../identity/IdentityContext'
import { Badge, can, label, Load, loadProject, ProjectHeader, revisionUrl, useSave } from '../workflow/shared'

const stages = [
  ['InitialDesign', 'Initial Design'],
  ['MallSigned', 'Mall Signed'],
  ['Construction', 'Construction'],
  ['ProductionOrder', 'Production Order'],
] as const
const reasons = ['ClientChange', 'MallRequirement', 'SiteConditionChange', 'ManufacturingIssue', 'Other'] as const
const fileRoles = ['Drawing', 'SupportingFeedback', 'Other'] as const
const roleLabels: Record<(typeof fileRoles)[number], string> = { Drawing: 'Drawing', SupportingFeedback: 'Supporting Feedback', Other: 'Other' }

export function missingProductionDrawingFormats(fileNames: string[]) {
  return ['PDF', 'DWG'].filter(format => !fileNames.some(name => name.toLowerCase().endsWith('.' + format.toLowerCase())))
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>
}

export function ProjectDrawingsPage({ projectId }: { projectId: string }) {
  return <Load key={projectId} load={signal => Promise.all([
    loadProject(projectId, signal),
    fetchDrawingRevisions(projectId, signal),
    fetchDesignApprovals(projectId, signal),
  ])}>
    {([project, revisions, approvals], refresh) =>
      <ProjectDrawings project={project} revisions={revisions} approvals={approvals} refresh={refresh} />}
  </Load>
}

function ProjectDrawings({ project, revisions, approvals, refresh }: {
  project: RegisterProject
  revisions: DrawingRevisionRecord[]
  approvals: DesignApprovalRecord[]
  refresh: () => void
}) {
  const { user } = useIdentity()
  const { hash, state } = useLocation()
  const confirmation = useRef<HTMLDialogElement>(null)
  const { busy, save, message } = useSave()
  const currentDesign = revisions.find(revision => revision.stage === 'InitialDesign' && revision.isCurrent)
  const currentApproval = approvals.find(approval => approval.drawingRevisionId === currentDesign?.id)
  const canManage = can(user, project, 'drawings')
  const canApprove = can(user, project, 'drawings', 'design.approval')

  useEffect(() => {
    if (hash.startsWith('#drawing-')) document.getElementById(hash.slice(1))?.scrollIntoView?.()
  }, [hash])

  return <div className="page-stack">
    <ProjectHeader project={project} active="Drawings" showNavigation={false} />
    <PageHeading title="Project Drawings" />
    {typeof state?.notice === 'string' && <div className="alert alert-success" role="status">{state.notice}</div>}
    {message}
    <section className="panel drawing-approval-placeholder" aria-labelledby="drawing-approval-title">
      <div>
        <h2 id="drawing-approval-title">Design Approval</h2>
        {currentApproval
          ? <p>Initial Design {currentApproval.revisionNumber} · {currentApproval.approvedBy} · {formatDateTime(currentApproval.approvedAt)}</p>
          : <p>{currentDesign ? `Initial Design ${currentDesign.revisionNumber} is awaiting approval.` : 'Add an Initial Design revision to request approval.'}</p>}
      </div>
      <Badge value={currentApproval ? 'Approved' : 'Pending'} />
      {currentDesign && !currentApproval && canApprove &&
        <button className="button button-primary" onClick={() => confirmation.current?.showModal()} disabled={busy}>Approve Design</button>}
    </section>
    {currentDesign && <dialog ref={confirmation} className="!m-auto w-[min(90vw,28rem)] rounded-xl p-6 backdrop:bg-black/30" aria-labelledby="approve-design-title">
      <form method="dialog" className="page-stack" onSubmit={event => {
        event.preventDefault()
        void save(async () => {
          confirmation.current?.close()
          await postRecord(`/projects/${encodeURIComponent(project.id)}/design-approval`, { revisionId: currentDesign.id })
          refresh()
        })
      }}>
        <h2 id="approve-design-title">Approve Initial Design {currentDesign.revisionNumber}?</h2>
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={() => confirmation.current?.close()}>Cancel</button>
          <button className="button button-primary" disabled={busy}>Approve Revision</button>
        </div>
      </form>
    </dialog>}
    {stages.map(([stage, name]) => {
      const stageRevisions = revisions.filter(revision => revision.stage === stage)
      return <section className="panel drawing-stage-panel" key={stage} aria-labelledby={stage}>
        <div className="panel-heading">
          <h2 id={stage}>{name}</h2>
          {canManage && <Link className="button button-secondary" to={revisionUrl(project.id, stage)} state={state} aria-label={`Add ${name} Revision`}>+ Add Revision</Link>}
        </div>
        {stageRevisions.length === 0 ? <p className="timeline-empty">No revision recorded.</p> :
          <div className="drawing-revision-list">{stageRevisions.map(revision =>
            <RevisionCard key={revision.id} revision={revision} approval={approvals.find(item => item.drawingRevisionId === revision.id)} />)}</div>}
      </section>
    })}
  </div>
}

function RevisionCard({ revision, approval }: { revision: DrawingRevisionRecord; approval?: DesignApprovalRecord }) {
  return <article id={`drawing-${revision.id}`} className="drawing-revision-card">
    <div className="drawing-revision-heading">
      <h3>Revision {revision.revisionNumber}</h3>
      <div><Badge value={revision.isCurrent ? 'Current' : 'Previous'} /><time dateTime={revision.createdAt}>{formatDateTime(revision.createdAt)}</time></div>
    </div>
    <dl className="detail-list">
      <div className="detail-item"><dt>Change Scope</dt><dd>{label(revision.changeScope)}</dd></div>
      <div className="detail-item"><dt>Change Reason</dt><dd>{label(revision.changeReason)}</dd></div>
      <div className="detail-item"><dt>Author</dt><dd>{revision.createdByName}</dd></div>
      {revision.changeSummary && <div className="detail-item"><dt>Summary</dt><dd>{revision.changeSummary}</dd></div>}
      {revision.affectedPagesOrAreas && <div className="detail-item"><dt>Affected Pages / Areas</dt><dd>{revision.affectedPagesOrAreas}</dd></div>}
      {revision.feedbackOrChangeRequest && <div className="detail-item"><dt>Feedback or Change Request</dt><dd>{revision.feedbackOrChangeRequest}</dd></div>}
      {approval && <div className="detail-item"><dt>Approved by</dt><dd>{approval.approvedBy} · {formatDateTime(approval.approvedAt)}</dd></div>}
    </dl>
    <h4>Revision Files</h4>
    <DrawingRevisionFiles revision={revision} />
  </article>
}

export function DrawingRevisionFiles({ revision }: { revision: DrawingRevisionRecord }) {
  return <div className="drawing-file-list">
      {revision.files.map(file => {
        const path = `/api/drawings/${encodeURIComponent(revision.id)}/files/${encodeURIComponent(file.id)}`
        const pdf = /\.pdf$/i.test(file.fileName)
        const canPreview = pdf || /\.(png|jpe?g|gif|webp)$/i.test(file.fileName)
        return <div className="drawing-file-row" key={file.id}>
          <div className="drawing-file-details">
            <strong><FileName name={file.fileName} previewUrl={canPreview ? `${path}/preview` : undefined}
              previewInNewTab={pdf} /></strong>
            <small>{label(file.role)} · {Math.ceil(file.fileSize / 1024)} KB</small>
          </div>
          <a className="button button-secondary button-small drawing-file-download" href={`${path}/download`}
            aria-label={`Download ${file.fileName}`}>
            <span aria-hidden="true" className="material-symbols-outlined">download</span>
            Download
          </a>
        </div>
      })}
  </div>
}

export function CreateDrawingRevisionPage() {
  const [searchParams] = useSearchParams()
  const projectId = searchParams.get('projectId') ?? ''
  if (!projectId) return <p>Select a project in the <Link to="/drawings">Drawings Register</Link>.</p>
  return <Load key={projectId} load={signal => loadProject(projectId, signal)}>
    {project => <RevisionForm project={project} />}
  </Load>
}

function RevisionForm({ project }: { project: RegisterProject }) {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { state } = useLocation()
  const { user } = useIdentity()
  const projectId = project.id
  const requestedStage = searchParams.get('stage')
  const [stage, setStage] = useState(stages.find(([key, name]) => key === requestedStage || name === requestedStage)?.[0] ?? 'InitialDesign')
  const [scope, setScope] = useState<'FullSet' | 'Partial'>('FullSet')
  const [reason, setReason] = useState<(typeof reasons)[number]>('ClientChange')
  const [summary, setSummary] = useState('')
  const [feedback, setFeedback] = useState('')
  const [affected, setAffected] = useState('')
  const [files, setFiles] = useState<Array<{ file: File; role: (typeof fileRoles)[number] }>>([])
  const [errors, setErrors] = useState<string[]>([])
  const [isSaving, setIsSaving] = useState(false)
  const canManageProject = can(user, project, 'drawings')
  const requiresProductionFiles = stage === 'ProductionOrder'
  const canSaveFiles = files.length > 0 && (!requiresProductionFiles ||
    missingProductionDrawingFormats(files.filter(item => item.file.size > 0).map(item => item.file.name)).length === 0)

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const selected = [...(event.target.files ?? [])]
    setFiles((current) => [...current, ...selected.map((file) => ({ file, role: 'Drawing' as const }))])
    event.target.value = ''
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSaving || !canManageProject || !canSaveFiles) return
    setIsSaving(true)
    setErrors([])
    try {
      const revision = await createDrawingRevision({
        projectId, stage, changeScope: scope, changeReason: reason, changeSummary: summary,
        feedbackOrChangeRequest: feedback, affectedPagesOrAreas: affected,
        files: files.map(({ file, role }) => ({ file, role })),
      })
      navigate(returnPath, { replace: true, state: { ...state, notice: `Revision ${revision.revisionNumber} created and set as current.` } })
    } catch (error: unknown) {
      setErrors([getErrorMessage(error)])
    } finally { setIsSaving(false) }
  }

  const returnPath = projectLinks(projectId).Drawings
  return <div className="page-stack">
    <ProjectHeader project={project} active="Drawings" />
    <PageHeading title="Create Drawing Revision" actions={<Link className="button button-secondary" to={returnPath} state={state}>Cancel</Link>} />
    {!canManageProject && <div className="alert alert-error" role="alert">You do not have permission to create a Drawing Revision for this Project.</div>}
    {canManageProject && <>
    <form className="form-card drawing-revision-form" onSubmit={(event) => void handleSubmit(event)} aria-busy={isSaving}>
      <section className="form-section"><div className="section-heading"><div><h2>Revision Identity & Scope</h2></div></div><div className="field-grid field-grid-2">
        <Field label="Stage"><select value={stage} onChange={(event) => setStage(event.target.value as typeof stage)}>{stages.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
        <Field label="Change Reason"><select value={reason} onChange={(event) => setReason(event.target.value as (typeof reasons)[number])}>{reasons.map((value) => <option key={value} value={value}>{value.replace(/([a-z])([A-Z])/g, '$1 $2')}</option>)}</select></Field>
        <Field label="Change Scope"><select value={scope} onChange={(event) => setScope(event.target.value === 'Partial' ? 'Partial' : 'FullSet')}><option value="FullSet">Full Set</option><option value="Partial">Partial</option></select></Field>
        {scope === 'Partial' && <Field label="Affected Pages / Areas"><input value={affected} onChange={(event) => setAffected(event.target.value)} required /></Field>}
        <Field label="Change Summary"><textarea value={summary} onChange={(event) => setSummary(event.target.value)} rows={3} /></Field>
        <Field label="Feedback or Change Request"><textarea value={feedback} onChange={(event) => setFeedback(event.target.value)} rows={3} /></Field>
      </div></section>
      <section className="form-section">
        <div className="section-heading">
          <div>
            <h2>Revision Files</h2>
            <p className="section-note">{requiresProductionFiles ? 'Attach both a PDF and a DWG file.' : 'At least one file is required.'}</p>
          </div>
          <label className="button button-secondary button-small file-picker-button">
            <span aria-hidden="true" className="material-symbols-outlined">upload</span>
            Add File<input aria-label="Add File" type="file" multiple onChange={addFiles} />
          </label>
        </div>
        {files.map((item, index) => <div className="drawing-upload-row" key={`${item.file.name}-${item.file.lastModified}-${index}`}><span><strong><FileName name={item.file.name} /></strong><small>{Math.ceil(item.file.size / 1024)} KB</small></span><select aria-label={`File role for ${item.file.name}`} value={item.role} onChange={(event) => setFiles((current) => current.map((entry, entryIndex) => entryIndex === index ? { ...entry, role: event.target.value as (typeof fileRoles)[number] } : entry))}>{fileRoles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}</select><button className="button button-secondary button-small" type="button" onClick={() => setFiles((current) => current.filter((_, entryIndex) => entryIndex !== index))}>Remove</button></div>)}
      </section>
      {errors.length > 0 && <div className="alert alert-error" role="alert"><strong>Revision could not be saved</strong><ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul></div>}
      <div className="form-actions"><Link className="button button-secondary" to={returnPath} state={state}>Cancel</Link><button className="button button-primary" type="submit" disabled={isSaving || !canSaveFiles}>{isSaving ? 'Saving Revision…' : 'Save Revision'}</button></div>
    </form>
    </>}
  </div>
}
