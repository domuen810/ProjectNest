import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import PageHeading from '../../components/PageHeading'
import StatusBadge from '../../components/StatusBadge'
import ProjectLifecycleTimeline from './ProjectLifecycleTimeline'
import { fetchProject, fetchProjectLifecycleTimeline, getErrorMessage } from '../../lib/api'
import { formatDate, formatDateTime } from '../../lib/format'
import type { Project, ProjectLifecycleTimeline as ProjectLifecycleTimelineData } from '../../types'

const natures = ['New', 'Renovation']
const categories = ['Permanent counter', 'Independent beauty room']
const counterTypes = ['Full island', 'Half island', 'Combined counter', 'Wall counter']
const counterLocations = ['Same location', 'Relocated']

function Detail({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div className="detail-item">
      <dt>{label}</dt>
      <dd>{value === null || value === undefined || value === '' ? '—' : value}</dd>
    </div>
  )
}

export default function ProjectDetailPage() {
  const { projectId = '' } = useParams()
  const [project, setProject] = useState<Project | null>(null)
  const [timeline, setTimeline] = useState<ProjectLifecycleTimelineData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [timelineError, setTimelineError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isTimelineLoading, setIsTimelineLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    setProject(null)
    setTimeline(null)
    setError(null)
    setTimelineError(null)
    setIsLoading(true)
    setIsTimelineLoading(true)

    async function loadProject() {
      try {
        setProject(await fetchProject(projectId, controller.signal))
      } catch (loadError: unknown) {
        if (!controller.signal.aborted) setError(getErrorMessage(loadError))
      } finally {
        if (!controller.signal.aborted) setIsLoading(false)
      }
    }

    async function loadTimeline() {
      try {
        setTimeline(await fetchProjectLifecycleTimeline(projectId, controller.signal))
      } catch (loadError: unknown) {
        if (!controller.signal.aborted) setTimelineError(getErrorMessage(loadError))
      } finally {
        if (!controller.signal.aborted) setIsTimelineLoading(false)
      }
    }

    void loadProject()
    void loadTimeline()
    return () => controller.abort()
  }, [projectId])

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="Work management / Projects / Record"
        title={project?.projectNumber ?? 'Project details'}
        description="Read-only core project information from the Project API."
        actions={<Link className="button button-secondary" to="/projects">Back to projects</Link>}
      />

      {isLoading && <div className="state-block">Loading project…</div>}
      {error && (
        <div className="alert alert-error" role="alert">
          <strong>Project could not be loaded</strong>
          <p>{error}</p>
        </div>
      )}
      {project && (
        <>
          <section className="detail-hero panel">
            <div className="detail-hero-main">
              <span className="project-avatar" aria-hidden="true">
                {project.projectNumber.slice(0, 2).toUpperCase()}
              </span>
              <div>
                <p className="eyebrow">{project.brandNameSnapshot} · {project.mallNameSnapshot}</p>
                <h2>{project.projectNumber}</h2>
                <p>
                  {natures[project.projectNature] ?? 'Unknown nature'} ·{' '}
                  {categories[project.projectCategory] ?? 'Unknown category'}
                </p>
              </div>
            </div>
            <StatusBadge kind="project" value={project.status} />
          </section>

          <nav className="project-tabs" aria-label="Project sections">
            <Link className="project-tab project-tab-active" to={`/projects/${project.id}#overview`}>Overview</Link>
            <Link className="project-tab" to={`/surveys?projectId=${encodeURIComponent(project.id)}`}>Surveys</Link>
            <Link className="project-tab" to={`/drawings?projectId=${encodeURIComponent(project.id)}`}>Drawings <span className="nav-status">Preview</span></Link>
            <Link className="project-tab" to={`/production?projectId=${encodeURIComponent(project.id)}`}>Production <span className="nav-status">Preview</span></Link>
            <a className="project-tab" href="#timeline">History</a>
          </nav>

          {isTimelineLoading && (
            <section className="panel lifecycle-panel" aria-live="polite">
              <div className="state-block">Loading project lifecycle data…</div>
            </section>
          )}
          {timelineError && (
            <div className="alert alert-error" role="alert">
              <strong>Project lifecycle data could not be loaded</strong>
              <p>{timelineError}</p>
            </div>
          )}
          {timeline && (
            <ProjectLifecycleTimeline project={project} timeline={timeline} />
          )}

          <div className="detail-grid" id="overview">
            <section className="panel detail-panel">
              <div className="panel-heading">
                <div><p className="eyebrow">Project record</p><h2>Overview</h2></div>
              </div>
              <dl className="detail-list">
                <Detail label="Project ID" value={project.id} />
                <Detail label="Store ID" value={project.storeId} />
                <Detail label="Nature" value={natures[project.projectNature]} />
                <Detail label="Category" value={categories[project.projectCategory]} />
                <Detail label="Opening date" value={formatDate(project.openingDate)} />
                <Detail label="Responsible Designer ID" value={project.responsibleDesignerId ?? 'Not assigned'} />
                <Detail label="Initial area" value={project.initialArea ?? '—'} />
                <Detail label="Measured area" value={project.measuredArea ?? '—'} />
                <Detail label="Location" value={[project.floor, project.shopNumber].filter(Boolean).join(' · ')} />
                <Detail label="Created" value={formatDateTime(project.createdAt)} />
              </dl>
            </section>

            <section className="panel detail-panel">
              <div className="panel-heading">
                <div><p className="eyebrow">Commercial allocation</p><h2>Brand & Mall shares</h2></div>
              </div>
              <div className="allocation-visual">
                <div className="allocation-row">
                  <span><i className="allocation-dot allocation-brand" /> Brand</span>
                  <strong>{project.brandPaymentPercentage}%</strong>
                </div>
                <div className="allocation-bar">
                  <span style={{ width: `${project.brandPaymentPercentage}%` }} />
                </div>
                <div className="allocation-row">
                  <span><i className="allocation-dot allocation-mall" /> Mall</span>
                  <strong>{project.mallPaymentPercentage}%</strong>
                </div>
                <p className="inline-note">Cost allocation shares; not contract instalments.</p>
              </div>
              <div className="detail-divider" />
              <dl className="detail-list">
                <Detail label="Counter type" value={project.counterType == null ? '—' : counterTypes[project.counterType]} />
                <Detail label="Integrated beauty room" value={project.hasIntegratedBeautyRoom == null ? '—' : project.hasIntegratedBeautyRoom ? 'Yes' : 'No'} />
                <Detail label="Temporary counter" value={project.requiresTemporaryCounter ? 'Required' : 'Not required'} />
                <Detail label="Temporary counter notes" value={project.temporaryCounterNotes} />
                <Detail label="Existing counter" value={project.hasExistingCounter == null ? '—' : project.hasExistingCounter ? 'Yes' : 'No'} />
                <Detail label="Existing counter location" value={project.existingCounterLocationRelation == null ? '—' : counterLocations[project.existingCounterLocationRelation]} />
                <Detail label="Removal required" value={project.requiresExistingCounterRemoval ? 'Yes' : 'No'} />
                <Detail label="Removal reason" value={project.existingCounterRemovalReason} />
              </dl>
            </section>

            <section className="panel detail-panel">
              <div className="panel-heading">
                <div><p className="eyebrow">Project brief</p><h2>Requirements</h2></div>
              </div>
              <p className="long-value">{project.initialRequirements || 'No initial requirements recorded.'}</p>
            </section>

            <section className="panel detail-panel">
              <div className="panel-heading">
                <div><p className="eyebrow">Record snapshots</p><h2>Contacts</h2></div>
              </div>
              <dl className="detail-list">
                <Detail label="Brand contact" value={project.brandContactName} />
                <Detail label="Brand position" value={project.brandContactPosition} />
                <Detail label="Brand phone" value={project.brandContactPhone} />
                <Detail label="Brand email" value={project.brandContactEmail} />
                <Detail label="Mall contact" value={project.mallContactName} />
                <Detail label="Mall position" value={project.mallContactPosition} />
                <Detail label="Mall phone" value={project.mallContactPhone} />
                <Detail label="Mall email" value={project.mallContactEmail} />
              </dl>
            </section>
          </div>
          <div className="info-banner">
            Timeline progress uses persisted survey, drawing and production records. Survey work orders, visits and survey file downloads are available from Site surveys; Drawing and Production editing and file actions remain unavailable.
          </div>
        </>
      )}
    </div>
  )
}
