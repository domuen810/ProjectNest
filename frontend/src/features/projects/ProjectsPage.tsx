import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import PageHeading from '../../components/PageHeading'
import StatusBadge from '../../components/StatusBadge'
import { fetchProjects, getErrorMessage } from '../../lib/api'
import { formatDate } from '../../lib/format'
import type { Project } from '../../types'
import { useIdentity } from '../identity/IdentityContext'

const natures = ['New', 'Renovation']
const categories = ['Permanent counter', 'Independent beauty room']
const statuses = ['Active', 'Paused', 'Cancelled', 'Completed']

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const location = useLocation()
  const { user } = useIdentity()
  const canManageProjects = user?.permissions.includes('projects.manage') ?? false
  const notice =
    typeof location.state === 'object' &&
    location.state !== null &&
    'notice' in location.state &&
    typeof location.state.notice === 'string'
      ? location.state.notice
      : null

  async function loadProjects(showRefresh = false) {
    if (showRefresh) setIsRefreshing(true)
    try {
      setProjects(await fetchProjects())
      setError(null)
    } catch (loadError: unknown) {
      setError(getErrorMessage(loadError))
    } finally {
      setIsLoading(false)
      setIsRefreshing(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    async function loadInitial() {
      try {
        setProjects(await fetchProjects(controller.signal))
        setError(null)
      } catch (loadError: unknown) {
        if (!controller.signal.aborted) setError(getErrorMessage(loadError))
      } finally {
        if (!controller.signal.aborted) setIsLoading(false)
      }
    }

    void loadInitial()
    return () => controller.abort()
  }, [])

  const filteredProjects = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    return (projects ?? []).filter((project) => {
      const matchesStatus =
        statusFilter === 'all' || project.status === Number(statusFilter)
      const searchable = [
        project.projectNumber,
        project.brandNameSnapshot,
        project.mallNameSnapshot,
        project.storeId,
      ]
        .join(' ')
        .toLowerCase()

      return matchesStatus && (!normalizedQuery || searchable.includes(normalizedQuery))
    })
  }, [projects, query, statusFilter])

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="Work management / Live module"
        title="Projects"
        description="The core project record connects each Store to survey, drawing and production work."
        actions={
          <>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => void loadProjects(true)}
              disabled={isRefreshing}
            >
              {isRefreshing ? 'Refreshing…' : 'Refresh'}
            </button>
            {canManageProjects && (
              <Link className="button button-primary" to="/projects/new">
                <span aria-hidden="true">+</span> Create project
              </Link>
            )}
          </>
        }
      />

      {notice && <div className="alert alert-success" role="status">{notice}</div>}

      <section className="panel" aria-labelledby="project-list-title">
        <div className="panel-toolbar">
          <div>
            <h2 id="project-list-title">Project register</h2>
            <p>{projects?.length ?? '—'} records · read from the Project API</p>
          </div>
          <div className="table-controls">
            <label className="search-field">
              <span className="visually-hidden">Search projects</span>
              <input
                type="search"
                placeholder="Search number, Brand, Mall…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <label className="filter-field">
              <span className="visually-hidden">Filter by status</span>
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="all">All statuses</option>
                {statuses.map((status, value) => (
                  <option key={status} value={value}>{status}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {isLoading && <div className="state-block">Loading projects…</div>}
        {error && (
          <div className="state-block state-error" role="alert">
            <strong>Projects could not be loaded</strong>
            <p>{error}</p>
            <button className="button button-secondary button-small" type="button" onClick={() => void loadProjects()}>
              Try again
            </button>
          </div>
        )}
        {!isLoading && !error && filteredProjects.length === 0 && (
          <div className="empty-state">
            <span className="empty-state-mark" aria-hidden="true">P</span>
            <h3>{projects?.length ? 'No matching projects' : 'No projects yet'}</h3>
            <p>
              {projects?.length
                ? 'Adjust the search or status filter.'
                : 'Create the first project to start a Store work record.'}
            </p>
            {projects?.length === 0 && canManageProjects && (
              <Link className="button button-primary button-small" to="/projects/new">Create project</Link>
            )}
          </div>
        )}
        {!isLoading && !error && filteredProjects.length > 0 && (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Brand / Mall</th>
                  <th>Nature & category</th>
                  <th>Opening date</th>
                  <th>Responsible Designer</th>
                  <th>Status</th>
                  <th><span className="visually-hidden">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {filteredProjects.map((project) => (
                  <tr key={project.id}>
                    <td>
                      <Link className="table-primary-link" to={`/projects/${project.id}`}>
                        {project.projectNumber}
                      </Link>
                      <span className="table-secondary">Store {project.storeId.slice(0, 8)}…</span>
                    </td>
                    <td>
                      <strong>{project.brandNameSnapshot}</strong>
                      <span className="table-secondary">{project.mallNameSnapshot}</span>
                    </td>
                    <td>
                      {natures[project.projectNature] ?? `Unknown (${project.projectNature})`}
                      <span className="table-secondary">
                        {categories[project.projectCategory] ?? `Unknown (${project.projectCategory})`}
                      </span>
                    </td>
                    <td>{formatDate(project.openingDate)}</td>
                    <td>
                      {project.responsibleDesignerId
                        ? <code title={project.responsibleDesignerId}>{project.responsibleDesignerId.slice(0, 8)}…</code>
                        : <span className="muted-cell">Unassigned</span>}
                    </td>
                    <td><StatusBadge kind="project" value={project.status} /></td>
                    <td><Link className="row-link" to={`/projects/${project.id}`} aria-label={`View ${project.projectNumber}`}>View</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="page-footnote">
        Project editing, assignment changes and status transitions are not exposed by the current API.
      </p>
    </div>
  )
}
