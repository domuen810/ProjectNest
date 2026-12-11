import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchProjects, fetchProductionOrders, fetchStores, fetchSurveyWorkspace, getErrorMessage } from '../../lib/api'
import type { Project, ProductionOrderRecord, Store, SurveyWorkspace } from '../../types'

type MetricProps = {
  label: string
  value: number | string
  detail?: string
  pending?: boolean
}

function SummaryMetric({ label, value, detail, pending = false }: MetricProps) {
  return (
    <div className={`portfolio-metric${pending ? ' portfolio-metric-pending' : ''}`}>
      <span className="portfolio-metric-label">{label}</span>
      <strong className="portfolio-metric-value">{value}</strong>
      {detail && <span className="portfolio-metric-detail">{detail}</span>}
    </div>
  )
}

function WorkloadMetric({
  label,
  inProgress,
  completed,
  note,
}: {
  label: string
  inProgress: number | string
  completed: number | string
  note: string
}) {
  return (
    <article className="workflow-metric-card">
      <div className="workflow-metric-heading">
        <h3>{label}</h3>
        <span>{label === 'Surveys' ? 'Survey Work Orders' : label === 'Drawings' ? 'Drawing Revisions' : 'Production Orders'}</span>
      </div>
      <dl>
        <div><dt>In Progress</dt><dd>{inProgress}</dd></div>
        <div><dt>Completed</dt><dd>{completed}</dd></div>
      </dl>
      <p>{note}</p>
    </article>
  )
}

export default function DashboardPage() {
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [surveyWorkspace, setSurveyWorkspace] = useState<SurveyWorkspace | null>(null)
  const [productionOrders, setProductionOrders] = useState<ProductionOrderRecord[] | null>(null)
  const [stores, setStores] = useState<Store[] | null>(null)
  const [projectError, setProjectError] = useState<string | null>(null)
  const [surveyError, setSurveyError] = useState<string | null>(null)
  const [productionError, setProductionError] = useState<string | null>(null)
  const [storeError, setStoreError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()

    async function loadOverview() {
      const [projectResult, surveyResult, productionResult, storeResult] = await Promise.allSettled([
        fetchProjects(controller.signal),
        fetchSurveyWorkspace({}, controller.signal),
        fetchProductionOrders(undefined, controller.signal),
        fetchStores(controller.signal),
      ])

      if (controller.signal.aborted) return

      if (projectResult.status === 'fulfilled') {
        setProjects(projectResult.value)
        setProjectError(null)
      } else {
        setProjectError(getErrorMessage(projectResult.reason))
      }

      if (surveyResult.status === 'fulfilled') {
        setSurveyWorkspace(surveyResult.value)
        setSurveyError(null)
      } else {
        setSurveyError(getErrorMessage(surveyResult.reason))
      }

      if (productionResult.status === 'fulfilled') {
        setProductionOrders(productionResult.value)
        setProductionError(null)
      } else {
        setProductionError(getErrorMessage(productionResult.reason))
      }

      if (storeResult.status === 'fulfilled') {
        setStores(storeResult.value)
        setStoreError(null)
      } else {
        setStoreError(getErrorMessage(storeResult.reason))
      }

      setIsLoading(false)
    }

    void loadOverview()
    return () => controller.abort()
  }, [])

  const projectsByBrand = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>()
    const storeById = new Map((stores ?? []).map((store) => [store.id, store]))
    for (const project of projects ?? []) {
      const store = storeById.get(project.storeId)
      const key = store?.brandId ?? `snapshot:${project.brandNameSnapshot}`
      const current = counts.get(key)
      counts.set(key, { name: store?.brandName ?? project.brandNameSnapshot, count: (current?.count ?? 0) + 1 })
    }
    return [...counts.entries()].map(([id, value]) => ({ id, ...value })).sort((a, b) => a.name.localeCompare(b.name))
  }, [projects, stores])

  const pausedProjects = projects?.filter((project) => project.status === 1).length
  const completedProjects = projects?.filter((project) => project.status === 3).length
  const inProgressSurveyOrders = surveyWorkspace?.workOrders.filter(
    ({ workOrder }) => workOrder.status === 'InProgress',
  ).length
  const completedSurveyOrders = surveyWorkspace?.workOrders.filter(
    ({ workOrder }) => workOrder.status === 'Completed',
  ).length
  const inProductionProjects = new Set((productionOrders ?? []).filter((order) => order.status === 'InProduction').map((order) => order.projectId)).size
  const inProductionOrders = productionOrders?.filter((order) => order.status === 'InProduction').length
  const completedProductionOrders = productionOrders?.filter((order) => order.status === 'Completed').length

  return (
    <div className="portfolio-overview page-stack">
      <header className="portfolio-page-heading">
        <div>
          <p className="eyebrow">Overview</p>
          <h1>Company Portfolio Overview</h1>
          <p>A company-wide view of Projects and operational workload.</p>
        </div>
        <span className="portfolio-placeholder-note">Illustrative placeholders</span>
      </header>

      <div className="portfolio-definition-notice" role="note">
        <span aria-hidden="true">ⓘ</span>
        <p>Counts use placeholders where live data or an approved counting definition is unavailable.</p>
      </div>

      {projectError && <div className="alert alert-error" role="alert">Projects unavailable: {projectError}</div>}

      <div className="portfolio-overview-grid">
        <section className="portfolio-panel portfolio-summary" aria-labelledby="portfolio-summary-title">
          <div className="portfolio-panel-heading">
            <div>
              <h2 id="portfolio-summary-title">Project Portfolio Summary</h2>
              <p>Project-level measures. In Design and In Production are independent and may overlap; values are not additive.</p>
            </div>
            <Link className="portfolio-action-link" to="/projects">View all Projects <span aria-hidden="true">→</span></Link>
          </div>
          <div className="portfolio-summary-grid" aria-label="Project portfolio metrics">
            <SummaryMetric label="Total Projects" value={isLoading ? '—' : projectError ? 'Unavailable' : projects?.length ?? 0} detail="Distinct Projects; includes Cancelled" />
            <SummaryMetric label="In Design" value="Definition pending" detail="No approved Project counting predicate" pending />
            <SummaryMetric label="In Production" value={productionError ? 'Unavailable' : isLoading ? '—' : inProductionProjects} detail="Distinct Projects with a Production Order In Production" pending={Boolean(productionError)} />
            <SummaryMetric label="Upcoming Opening" value="Definition pending" detail="Opening-date window and status scope pending" pending />
            <SummaryMetric label="Paused" value={isLoading ? '—' : projectError ? 'Unavailable' : pausedProjects ?? 0} detail="Project Status: Paused" />
            <SummaryMetric label="Completed" value={isLoading ? '—' : projectError ? 'Unavailable' : completedProjects ?? 0} detail="Project Status: Completed" />
          </div>
        </section>

        <section className="portfolio-panel portfolio-brand-panel" aria-labelledby="brand-distribution-title">
          <div className="portfolio-panel-heading">
            <div>
              <h2 id="brand-distribution-title">Project Distribution by Brand</h2>
              <p>Distinct Projects grouped by Brand.</p>
            </div>
          </div>
          {isLoading && <div className="state-block">Loading Project distribution…</div>}
          {!isLoading && !projectError && projectsByBrand.length === 0 && (
            <p className="portfolio-empty">No Projects recorded.</p>
          )}
          {!storeError && !projectError && projectsByBrand.length > 0 && (
            <div className="portfolio-brand-table-wrap">
              <table className="portfolio-brand-table">
                <thead><tr><th>Brand</th><th>Projects</th></tr></thead>
                <tbody>
                  {projectsByBrand.map(({ id, name, count }) => (
                    <tr key={id}>
                      <th scope="row"><Link to={id.startsWith('snapshot:') ? `/projects?brand=${encodeURIComponent(name)}` : `/projects?brandId=${encodeURIComponent(id)}`}>{name}</Link></th>
                      <td>{count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {storeError && !projectError && <div className="state-block state-error">Brand distribution unavailable: {storeError}</div>}
        </section>
      </div>

      <section className="portfolio-panel portfolio-workflow-panel" aria-labelledby="workflow-overview-title">
        <div className="portfolio-panel-heading">
          <div>
            <h2 id="workflow-overview-title">Workflow Overview</h2>
            <p>Record-level workload, separate from Project totals.</p>
          </div>
        </div>
        <div className="workflow-metric-grid">
          <WorkloadMetric
            label="Surveys"
            inProgress={surveyError ? 'Unavailable' : isLoading ? '—' : inProgressSurveyOrders ?? 0}
            completed={surveyError ? 'Unavailable' : isLoading ? '—' : completedSurveyOrders ?? 0}
            note={surveyError ? 'Survey Work Orders could not be loaded.' : 'Work Order status: In Progress / Completed'}
          />
          <WorkloadMetric
            label="Drawings"
            inProgress="Definition pending"
            completed="Definition pending"
            note="No approved mapping from Drawing Revision/Stage to these workload states."
          />
          <WorkloadMetric
            label="Production"
            inProgress={productionError ? 'Unavailable' : isLoading ? '—' : inProductionOrders ?? 0}
            completed={productionError ? 'Unavailable' : isLoading ? '—' : completedProductionOrders ?? 0}
            note={productionError ? 'Production Orders could not be loaded.' : 'Production Order status: In Production / Completed'}
          />
        </div>
      </section>
      <footer className="portfolio-page-footnote">
        <span>Project metrics and record-level workload are counted separately.</span>
        <span>Data scope follows the authorized workspace.</span>
      </footer>
    </div>
  )
}
