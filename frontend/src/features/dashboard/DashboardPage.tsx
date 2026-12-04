import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PageHeading from '../../components/PageHeading'
import StatusBadge from '../../components/StatusBadge'
import { fetchProjects, fetchStores, getErrorMessage } from '../../lib/api'
import { formatDate } from '../../lib/format'
import type { Project, Store } from '../../types'

const workflows = [
  {
    number: '01',
    title: 'Site surveys',
    description: 'Work orders, multiple visits, personnel and signed survey documents.',
    to: '/surveys',
  },
  {
    number: '02',
    title: 'Drawing revisions',
    description: 'Project-scoped stages, retained history and the current production drawing.',
    to: '/drawings',
  },
  {
    number: '03',
    title: 'Production visibility',
    description: 'Orders tied to drawings, with independent progress across fixed workshops.',
    to: '/production',
  },
]

function Metric({
  label,
  value,
  detail,
  tone,
}: {
  label: string
  value: number | string
  detail: string
  tone: 'green' | 'blue' | 'amber' | 'slate'
}) {
  return (
    <article className={`metric-card metric-${tone}`}>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      <span className="metric-detail">{detail}</span>
    </article>
  )
}

export default function DashboardPage() {
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [stores, setStores] = useState<Store[] | null>(null)
  const [projectError, setProjectError] = useState<string | null>(null)
  const [storeError, setStoreError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    async function loadOverview() {
      const [projectResult, storeResult] = await Promise.allSettled([
        fetchProjects(controller.signal),
        fetchStores(controller.signal),
      ])

      if (controller.signal.aborted) return

      if (projectResult.status === 'fulfilled') {
        setProjects(projectResult.value)
      } else {
        setProjectError(getErrorMessage(projectResult.reason))
      }
      if (storeResult.status === 'fulfilled') {
        setStores(storeResult.value)
      } else {
        setStoreError(getErrorMessage(storeResult.reason))
      }
      setIsLoading(false)
    }

    void loadOverview()
    return () => controller.abort()
  }, [])

  const activeProjects = projects?.filter((project) => project.status === 0).length
  const unassignedProjects = projects?.filter((project) => !project.responsibleDesignerId).length
  const openStores = stores?.filter((store) => store.status === 1).length
  const preOpeningStores = stores?.filter((store) => store.status === 0).length

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="ProjectNest / Operations"
        title="Good work starts with a clear picture."
        description="A live snapshot of project and Store records, with a guide to the operational workflow."
        actions={<Link className="button button-primary" to="/projects/new">＋ New project</Link>}
      />

      <div className="overview-banner">
        <div>
          <span className="live-dot" />
          <strong>Operational overview</strong>
          <span>Metrics use current API records</span>
        </div>
        <Link className="text-link" to="/projects">Open project register <span aria-hidden="true">→</span></Link>
      </div>

      <section className="metric-grid" aria-label="Portfolio metrics">
        <Metric label="Total projects" value={isLoading ? '—' : projects?.length ?? 'Error'} detail={projectError ?? 'All recorded project work'} tone="green" />
        <Metric label="Active projects" value={isLoading ? '—' : activeProjects ?? 'Error'} detail="Current status: Active" tone="blue" />
        <Metric label="Designer to assign" value={isLoading ? '—' : unassignedProjects ?? 'Error'} detail="Projects may begin unassigned" tone="amber" />
        <Metric label="Open Stores" value={isLoading ? '—' : openStores ?? 'Error'} detail={storeError ?? `${preOpeningStores ?? '—'} pre-opening locations`} tone="slate" />
      </section>

      <div className="dashboard-grid">
        <section className="panel portfolio-panel" aria-labelledby="portfolio-heading">
          <div className="panel-toolbar">
            <div><p className="eyebrow">Core project view</p><h2 id="portfolio-heading">Project portfolio</h2></div>
            <Link className="text-link" to="/projects">View all projects <span aria-hidden="true">→</span></Link>
          </div>
          {projectError && <p className="inline-error">Projects unavailable: {projectError}</p>}
          {isLoading && <div className="state-block">Loading portfolio…</div>}
          {!isLoading && !projectError && projects?.length === 0 && (
            <div className="empty-state compact-empty">
              <h3>Your project register is ready</h3>
              <p>Create the first Project after its Store location exists.</p>
              <Link className="button button-primary button-small" to="/projects/new">Create project</Link>
            </div>
          )}
          {!isLoading && projects && projects.length > 0 && (
            <div className="table-scroll">
              <table className="data-table dashboard-table">
                <thead><tr><th>Project</th><th>Brand / Mall</th><th>Opening</th><th>Status</th></tr></thead>
                <tbody>
                  {projects.slice(0, 6).map((project) => (
                    <tr key={project.id}>
                      <td><Link className="table-primary-link" to={`/projects/${project.id}`}>{project.projectNumber}</Link></td>
                      <td><strong>{project.brandNameSnapshot}</strong><span className="table-secondary">{project.mallNameSnapshot}</span></td>
                      <td>{formatDate(project.openingDate)}</td>
                      <td><StatusBadge kind="project" value={project.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="panel stores-summary" aria-labelledby="stores-summary-heading">
          <div className="panel-toolbar">
            <div><p className="eyebrow">Locations</p><h2 id="stores-summary-heading">Store lifecycle</h2></div>
            <Link className="text-link" to="/stores">All Stores <span aria-hidden="true">→</span></Link>
          </div>
          {storeError && <p className="inline-error">Stores unavailable: {storeError}</p>}
          {isLoading && <div className="state-block">Loading Stores…</div>}
          {!isLoading && stores && (
            <>
              <div className="store-counts">
                <div><strong>{stores.length}</strong><span>Total locations</span></div>
                <div><strong>{openStores ?? 0}</strong><span>Open</span></div>
                <div><strong>{preOpeningStores ?? 0}</strong><span>Pre-opening</span></div>
              </div>
              <ul className="store-preview-list">
                {stores.slice(0, 4).map((store) => (
                  <li key={store.id}>
                    <span className="store-avatar">{store.brandName.slice(0, 1).toUpperCase()}</span>
                    <span className="store-preview-name"><strong>{store.brandName}</strong><small>{store.mallName}</small></span>
                    <StatusBadge kind="store" value={store.status} />
                  </li>
                ))}
              </ul>
              {stores.length === 0 && <p className="empty-note">No Store locations recorded.</p>}
            </>
          )}
        </aside>
      </div>

      <section className="workflow-section" aria-labelledby="workflow-heading">
        <div className="section-heading">
          <div><p className="eyebrow">MVP lifecycle</p><h2 id="workflow-heading">From project brief to factory floor</h2></div>
          <span className="module-badge badge-preview">Workflow previews</span>
        </div>
        <div className="workflow-grid">
          {workflows.map((workflow) => (
            <Link className="workflow-card" to={workflow.to} key={workflow.number}>
              <span className="workflow-number">{workflow.number}</span>
              <div><h3>{workflow.title}</h3><p>{workflow.description}</p></div>
              <span className="workflow-arrow" aria-hidden="true">↗</span>
            </Link>
          ))}
        </div>
        <p className="page-footnote">
          Survey, drawing and production endpoints are not implemented yet; these areas show documented workflow previews only.
        </p>
      </section>
    </div>
  )
}
