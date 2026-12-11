import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import PageHeading from '../../components/PageHeading'
import StatusBadge from '../../components/StatusBadge'
import { createDrawingRevision, fetchDrawingRevisions, fetchProject, getErrorMessage } from '../../lib/api'
import { formatDate, formatDateTime } from '../../lib/format'
import type { DrawingRevisionRecord, Project } from '../../types'
import { useIdentity } from '../identity/IdentityContext'

const stages = [
  ['InitialDesign', 'Initial Design'],
  ['MallSigned', 'Mall Signed'],
  ['Construction', 'Construction'],
  ['ProductionOrder', 'Production Order'],
] as const
const reasons = ['ClientChange', 'MallRequirement', 'SiteConditionChange', 'ManufacturingIssue', 'Other'] as const
const fileRoles = ['Drawing', 'SupportingFeedback', 'Other'] as const
const roleLabels: Record<(typeof fileRoles)[number], string> = { Drawing: 'Drawing', SupportingFeedback: 'Supporting Feedback', Other: 'Other' }

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>
}

export function DrawingsPage() {
  const [searchParams] = useSearchParams()
  const projectId = searchParams.get('projectId') ?? ''
  const [project, setProject] = useState<Project | null>(null)
  const [revisions, setRevisions] = useState<DrawingRevisionRecord[]>([])
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const { user } = useIdentity()
  const location = useLocation()
  const notice = typeof location.state === 'object' && location.state && 'notice' in location.state && typeof location.state.notice === 'string' ? location.state.notice : null

  useEffect(() => {
    const controller = new AbortController()
    setProject(null)
    setRevisions([])
    setError(null)
    setIsLoading(true)
    Promise.all([
      projectId ? fetchProject(projectId, controller.signal) : Promise.resolve(null),
      fetchDrawingRevisions(projectId || undefined, controller.signal),
    ]).then(([loadedProject, loadedRevisions]) => {
      setProject(loadedProject)
      setRevisions(loadedRevisions)
    }).catch((loadError: unknown) => {
      if (!controller.signal.aborted) setError(getErrorMessage(loadError))
    }).finally(() => { if (!controller.signal.aborted) setIsLoading(false) })
    return () => controller.abort()
  }, [projectId])

  const canManageProject = Boolean(user?.permissions.includes('drawings.manage') ||
    (user?.permissions.includes('drawings.manage-assigned') && user.id === project?.responsibleDesignerId))
  const grouped = useMemo(() => stages.map(([key, label]) => ({
    key, label, revisions: revisions.filter((revision) => revision.stage === key),
  })), [revisions])

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow={project ? `Projects / ${project.projectNumber} / Drawings` : 'Work / Drawings'}
        title={project ? 'Project Drawings' : `Drawing Revisions${revisions.length ? ` (${revisions.length})` : ''}`}
        description={project ? `${project.brandNameSnapshot} · ${project.mallNameSnapshot}` : 'Project-scoped Drawing Revisions grouped by Stage and retained with their history.'}
        actions={project && canManageProject ? <Link className="button button-primary" to={`/drawings/new?projectId=${encodeURIComponent(project.id)}`}>+ Add Revision</Link> : undefined}
      />
      {project && (
        <section className="detail-hero panel">
          <div className="detail-hero-main"><span className="project-avatar" aria-hidden="true">{project.projectNumber.slice(0, 2)}</span><div><p className="eyebrow">{project.brandNameSnapshot} · {project.mallNameSnapshot}</p><h2>{project.projectNumber}</h2><p>Responsible Designer: {project.responsibleDesignerId ?? 'Unassigned'}</p></div></div>
          <StatusBadge kind="project" value={project.status} />
        </section>
      )}
      {project && <nav className="project-tabs" aria-label="Project sections">
        <Link className="project-tab" to={`/projects/${project.id}#overview`}>Overview</Link>
        <Link className="project-tab" to={`/surveys?projectId=${encodeURIComponent(project.id)}`}>Surveys</Link>
        <Link className="project-tab project-tab-active" to={`/drawings?projectId=${encodeURIComponent(project.id)}`}>Drawings</Link>
        <Link className="project-tab" to={`/production?projectId=${encodeURIComponent(project.id)}`}>Production</Link>
        <Link className="project-tab" to={`/projects/${project.id}#timeline`}>History</Link>
      </nav>}
      {notice && <div className="alert alert-success" role="status">{notice}</div>}
      {error && <div className="alert alert-error" role="alert"><strong>Drawing data could not be loaded</strong><p>{error}</p><button className="button button-secondary button-small" type="button" onClick={() => window.location.reload()}>Try again</button></div>}
      {project && <section className="panel drawing-approval-placeholder" aria-labelledby="drawing-approval-title">
        <div><p className="eyebrow">Separate milestone</p><h2 id="drawing-approval-title">Design Approval</h2><p>Design Approval is distinct from the Mall Signed drawing stage. Approval records and permission-aware actions are not represented by the current backend.</p></div>
        <span className="read-only-label">No approval record</span>
      </section>}
      {isLoading && <div className="state-block">Loading Drawing Revisions…</div>}
      {!isLoading && !error && projectId && grouped.map((group) => (
        <section className="panel drawing-stage-panel" key={group.key}>
          <div className="panel-heading"><div><p className="eyebrow">Drawing stage</p><h2>{group.label}</h2></div><span>{group.revisions.length} revisions</span></div>
          {group.revisions.length === 0 ? <p className="timeline-empty">No revision recorded.</p> : <div className="drawing-revision-list">
            {group.revisions.map((revision) => <RevisionCard key={revision.id} revision={revision} />)}
          </div>}
        </section>
      ))}
      {!isLoading && !error && !projectId && <section className="panel">
        {revisions.length === 0 ? <div className="empty-state"><h2>No Drawing Revisions recorded</h2></div> : <div className="table-scroll" role="region" aria-label="Drawing Revisions register; scroll horizontally to view all columns" tabIndex={0}>
          <table className="data-table data-table--drawings"><thead><tr><th>Project Number</th><th>Brand / Mall</th><th>Stage</th><th>Revision</th><th>Current</th><th>Scope</th><th>Change Reason</th><th>Created</th><th>Files</th></tr></thead><tbody>
            {revisions.map((revision) => <tr key={revision.id}><td><Link className="table-primary-link" to={`/projects/${revision.projectId}`}>{revision.projectNumber}</Link></td><td>{revision.brandName} · {revision.mallName}</td><td>{stageName(revision.stage)}</td><td>{revision.revisionNumber}</td><td>{revision.isCurrent ? 'Current' : 'Previous'}</td><td>{revision.changeScope}</td><td>{revision.changeReason}</td><td>{formatDate(revision.createdAt)}</td><td>{revision.files.length}</td></tr>)}
          </tbody></table>
        </div>}
      </section>}
    </div>
  )
}

function RevisionCard({ revision }: { revision: DrawingRevisionRecord }) {
  return <article className="drawing-revision-card">
    <div className="drawing-revision-heading"><div><span className="eyebrow">{revision.isCurrent ? 'Current Revision' : 'Previous Revision'}</span><h3>{revision.revisionNumber}</h3></div><div>{revision.isCurrent && <span className="status-badge status-badge-success">Current</span>}<time dateTime={revision.createdAt}>{formatDateTime(revision.createdAt)}</time></div></div>
    <dl className="detail-list"><div className="detail-item"><dt>Change Scope</dt><dd>{revision.changeScope}</dd></div><div className="detail-item"><dt>Change Reason</dt><dd>{revision.changeReason}</dd></div><div className="detail-item"><dt>Summary</dt><dd>{revision.changeSummary || '—'}</dd></div><div className="detail-item"><dt>Affected Pages / Areas</dt><dd>{revision.affectedPagesOrAreas || '—'}</dd></div><div className="detail-item"><dt>Author</dt><dd>{revision.createdByUserId}</dd></div></dl>
    {revision.feedbackOrChangeRequest && <p className="long-value">Feedback or Change Request: {revision.feedbackOrChangeRequest}</p>}
    <div className="drawing-file-list"><h4>Revision Files</h4>{revision.files.map((file) => <div className="drawing-file-row" key={file.id}><span><strong>{file.fileName}</strong><small>{file.role} · {file.contentType} · {Math.ceil(file.fileSize / 1024)} KB</small></span><div><a href={`/api/drawings/${revision.id}/files/${file.id}/preview`} target="_blank" rel="noreferrer">Preview</a><a href={`/api/drawings/${revision.id}/files/${file.id}/download`}>Download</a></div></div>)}</div>
  </article>
}

function stageName(stage: string) { return stages.find(([value]) => value === stage)?.[1] ?? stage }

export function CreateDrawingRevisionPage() {
  const [searchParams] = useSearchParams()
  const projectId = searchParams.get('projectId') ?? ''
  const navigate = useNavigate()
  const { user } = useIdentity()
  const [project, setProject] = useState<Project | null>(null)
  const [stage, setStage] = useState<string>('InitialDesign')
  const [scope, setScope] = useState<'FullSet' | 'Partial'>('FullSet')
  const [reason, setReason] = useState<(typeof reasons)[number]>('ClientChange')
  const [summary, setSummary] = useState('')
  const [feedback, setFeedback] = useState('')
  const [affected, setAffected] = useState('')
  const [files, setFiles] = useState<Array<{ file: File; role: (typeof fileRoles)[number] }>>([])
  const [errors, setErrors] = useState<string[]>([])
  const [isSaving, setIsSaving] = useState(false)
  const canManageProject = Boolean(user?.permissions.includes('drawings.manage') ||
    (user?.permissions.includes('drawings.manage-assigned') && user.id === project?.responsibleDesignerId))

  useEffect(() => {
    if (!projectId) return
    const controller = new AbortController()
    void fetchProject(projectId, controller.signal).then(setProject).catch(() => setProject(null))
    return () => controller.abort()
  }, [projectId])

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const selected = [...(event.target.files ?? [])]
    setFiles((current) => [...current, ...selected.map((file) => ({ file, role: 'Drawing' as const }))])
    event.target.value = ''
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSaving || !projectId) return
    setIsSaving(true)
    setErrors([])
    try {
      const revision = await createDrawingRevision({
        projectId, stage, changeScope: scope, changeReason: reason, changeSummary: summary,
        feedbackOrChangeRequest: feedback, affectedPagesOrAreas: affected,
        files: files.map(({ file, role }) => ({ file, role })),
      })
      navigate(`/drawings?projectId=${encodeURIComponent(projectId)}`, { replace: true, state: { notice: `Revision ${revision.revisionNumber} created and set as current.` } })
    } catch (error: unknown) {
      setErrors([getErrorMessage(error)])
    } finally { setIsSaving(false) }
  }

  if (!projectId) return <div className="alert alert-error" role="alert">A Project must be selected before creating a Drawing Revision. <Link to="/projects">Select a Project</Link>.</div>
  return <div className="page-stack">
    <PageHeading eyebrow={`Projects / ${project?.projectNumber ?? 'Project'} / Drawings / Create Revision`} title="Create Drawing Revision" description="Register an immutable drawing revision with its scope, change context, and required files." actions={<Link className="button button-secondary" to={`/drawings?projectId=${encodeURIComponent(projectId)}`}>Cancel</Link>} />
    {project && <section className="detail-hero panel"><div className="detail-hero-main"><span className="project-avatar" aria-hidden="true">{project.projectNumber.slice(0, 2)}</span><div><p className="eyebrow">{project.brandNameSnapshot} · {project.mallNameSnapshot}</p><h2>{project.projectNumber}</h2><p>Responsible Designer: {project.responsibleDesignerId ?? 'Unassigned'}</p></div></div><StatusBadge kind="project" value={project.status} /></section>}
    {!canManageProject && <div className="alert alert-error" role="alert">You do not have permission to create a Drawing Revision for this Project.</div>}
    <div className="info-banner"><span className="info-mark" aria-hidden="true">i</span><p>Revision Number is generated by the server within this Project and Stage. The new revision becomes current. No successful-measurement prerequisite is applied.</p></div>
    <form className="form-card drawing-revision-form" onSubmit={(event) => void handleSubmit(event)} aria-busy={isSaving}>
      <section className="form-section"><div className="section-heading"><div><p className="eyebrow">01 / Revision identity</p><h2>Revision Identity & Scope</h2></div></div><div className="field-grid field-grid-2">
        <Field label="Stage"><select value={stage} onChange={(event) => setStage(event.target.value)}>{stages.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
        <Field label="Change Reason"><select value={reason} onChange={(event) => setReason(event.target.value as (typeof reasons)[number])}>{reasons.map((value) => <option key={value} value={value}>{value.replace(/([a-z])([A-Z])/g, '$1 $2')}</option>)}</select></Field>
        <Field label="Change Scope"><select value={scope} onChange={(event) => setScope(event.target.value === 'Partial' ? 'Partial' : 'FullSet')}><option value="FullSet">Full Set</option><option value="Partial">Partial</option></select></Field>
        {scope === 'Partial' && <Field label="Affected Pages / Areas"><input value={affected} onChange={(event) => setAffected(event.target.value)} required /></Field>}
        <Field label="Change Summary"><textarea value={summary} onChange={(event) => setSummary(event.target.value)} rows={3} /></Field>
        <Field label="Feedback or Change Request"><textarea value={feedback} onChange={(event) => setFeedback(event.target.value)} rows={3} /></Field>
      </div></section>
      <section className="form-section"><div className="section-heading"><div><p className="eyebrow">02 / Required files</p><h2>Revision Files</h2><p className="section-note">At least one file is required.</p></div><label className="button button-secondary button-small file-picker-button">+ Add File<input type="file" multiple onChange={addFiles} /></label></div>
        {files.map((item, index) => <div className="drawing-upload-row" key={`${item.file.name}-${item.file.lastModified}-${index}`}><span><strong>{item.file.name}</strong><small>{Math.ceil(item.file.size / 1024)} KB</small></span><select aria-label={`File role for ${item.file.name}`} value={item.role} onChange={(event) => setFiles((current) => current.map((entry, entryIndex) => entryIndex === index ? { ...entry, role: event.target.value as (typeof fileRoles)[number] } : entry))}>{fileRoles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}</select><button className="button button-secondary button-small" type="button" onClick={() => setFiles((current) => current.filter((_, entryIndex) => entryIndex !== index))}>Remove</button></div>)}
      </section>
      {errors.length > 0 && <div className="alert alert-error" role="alert"><strong>Revision could not be saved</strong><ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul></div>}
      <div className="form-actions"><Link className="button button-secondary" to={`/drawings?projectId=${encodeURIComponent(projectId)}`}>Cancel</Link><button className="button button-primary" type="submit" disabled={isSaving || !canManageProject || files.length === 0}>{isSaving ? 'Saving Revision…' : 'Save Revision'}</button></div>
    </form>
  </div>
}
