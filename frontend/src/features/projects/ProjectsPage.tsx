import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import StatusBadge from '../../components/StatusBadge'
import { fetchProjects, fetchStores, getErrorMessage } from '../../lib/api'
import { formatDate } from '../../lib/format'
import type { Project, Store } from '../../types'

const natures = ['New', 'Renovation']
const categories = ['Permanent Counter', 'Independent Beauty Room']
const counterTypes = ['Full Island', 'Half Island', 'Combined Counter', 'Wall Counter']
const statuses = ['Active', 'Paused', 'Cancelled', 'Completed']
const pageSize = 5

type DateRange = { start: string; end: string }

function isCalendarDate(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.toISOString().slice(0, 10) === value
}

function parseDateRange(value: string): DateRange | null | false {
  const dates = value.match(/\d{4}-\d{2}-\d{2}/g)
  if (!value.trim()) return null
  if (!dates || dates.length > 2 || dates.some((date) => !isCalendarDate(date))) {
    return false
  }
  return { start: dates[0], end: dates[1] ?? dates[0] }
}

function withinDateRange(value: string | undefined, range: DateRange | null | false) {
  if (range === false) return false
  if (range === null) return true
  if (!value) return false
  const date = value.slice(0, 10)
  return date >= range.start && date <= range.end
}

function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
}) {
  return (
    <label className="stitch-project-filter">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>{children}</select>
    </label>
  )
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [stores, setStores] = useState<Store[]>([])
  const [projectError, setProjectError] = useState<string | null>(null)
  const [storeError, setStoreError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('Active')
  const [category, setCategory] = useState('Permanent Counter')
  const [brand, setBrand] = useState('All')
  const [mall, setMall] = useState('All')
  const [store, setStore] = useState('All')
  const [nature, setNature] = useState('All')
  const [counterType, setCounterType] = useState('All')
  const [designer, setDesigner] = useState('All')
  const [openingDateRange, setOpeningDateRange] = useState('')
  const [createdDateRange, setCreatedDateRange] = useState('')
  const [isFiltersOpen, setIsFiltersOpen] = useState(true)
  const [currentPage, setCurrentPage] = useState(1)

  useEffect(() => {
    const controller = new AbortController()
    async function loadProjects() {
      const [projectResult, storeResult] = await Promise.allSettled([
        fetchProjects(controller.signal),
        fetchStores(controller.signal),
      ])
      if (controller.signal.aborted) return

      if (projectResult.status === 'fulfilled') {
        setProjects(projectResult.value)
        setProjectError(null)
      } else {
        setProjectError(getErrorMessage(projectResult.reason))
      }

      if (storeResult.status === 'fulfilled') {
        setStores(storeResult.value)
        setStoreError(null)
      } else {
        setStoreError(getErrorMessage(storeResult.reason))
      }

      setIsLoading(false)
    }

    void loadProjects()
    return () => controller.abort()
  }, [])

  const storesById = useMemo(() => new Map(stores.map((item) => [item.id, item])), [stores])
  const rows = useMemo(() => (projects ?? []).map((project) => {
    const linkedStore = storesById.get(project.storeId)
    const storeLocation = linkedStore
      ? [linkedStore.unitNumber, linkedStore.storeCode].filter(Boolean).join(' · ')
      : ''
    return {
      project,
      brandName: project.brandNameSnapshot,
      mallName: project.mallNameSnapshot,
      storeName: [
        project.brandNameSnapshot,
        project.mallNameSnapshot,
        storeLocation,
      ].filter(Boolean).join(' — '),
      natureName: natures[project.projectNature] ?? `Unknown (${project.projectNature})`,
      categoryName: categories[project.projectCategory] ?? `Unknown (${project.projectCategory})`,
      counterTypeName: project.counterType == null
        ? '—'
        : counterTypes[project.counterType] ?? `Unknown (${project.counterType})`,
      statusName: statuses[project.status] ?? `Unknown (${project.status})`,
      designerName: project.responsibleDesignerId ? 'Assigned' : 'Unassigned',
    }
  }), [projects, storesById])

  const openingRange = useMemo(() => parseDateRange(openingDateRange), [openingDateRange])
  const createdRange = useMemo(() => parseDateRange(createdDateRange), [createdDateRange])
  const rangeError = (openingRange === false || createdRange === false)
    ? 'Enter a date as YYYY-MM-DD, or a start and end date in that format.'
    : null

  const filteredRows = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase()
    return rows.filter(({ project, brandName, mallName, storeName, natureName, categoryName, counterTypeName, statusName, designerName }) =>
      (!normalized || [
        project.projectNumber,
        project.id,
        project.storeId,
        brandName,
        mallName,
        storeName,
        natureName,
        categoryName,
        counterTypeName,
        statusName,
        designerName,
      ].some((value) => value.toLocaleLowerCase().includes(normalized))) &&
      (status === 'All' || statusName === status) &&
      (category === 'All' || categoryName === category) &&
      (brand === 'All' || brandName === brand) &&
      (mall === 'All' || mallName === mall) &&
      (store === 'All' || project.storeId === store) &&
      (nature === 'All' || natureName === nature) &&
      (counterType === 'All' || counterTypeName === counterType) &&
      (designer === 'All' || (designerName === 'Assigned' ? 'assigned' : 'unassigned') === designer.toLowerCase()) &&
      withinDateRange(project.openingDate, openingRange) &&
      withinDateRange(project.createdAt, createdRange))
  }, [brand, category, counterType, createdRange, designer, mall, nature, openingRange, query, rows, status, store])

  useEffect(() => {
    setCurrentPage(1)
  }, [brand, category, counterType, createdDateRange, designer, mall, nature, openingDateRange, query, status, store])

  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize))
  const visiblePage = Math.min(currentPage, pageCount)
  const visibleRows = filteredRows.slice((visiblePage - 1) * pageSize, visiblePage * pageSize)
  const brandOptions = [...new Set(rows.map((row) => row.brandName))].sort()
  const mallOptions = [...new Set(rows.map((row) => row.mallName))].sort()
  const counterOptions = [...new Set(rows.map((row) => row.counterTypeName).filter((value) => value !== '—'))].sort()
  const storeOptions = [...new Map(rows.map((row) => [row.project.storeId, row])).values()]

  const reset = () => {
    setQuery('')
    setStatus('All')
    setCategory('All')
    setBrand('All')
    setMall('All')
    setStore('All')
    setNature('All')
    setCounterType('All')
    setDesigner('All')
    setOpeningDateRange('')
    setCreatedDateRange('')
  }

  return (
    <div className="stitch-projects-page">
      {projectError && (
        <div className="alert alert-error" role="alert">
          <strong>Projects could not be loaded</strong>
          <p>{projectError}</p>
        </div>
      )}
      {storeError && <p className="page-footnote" role="status">Store details are unavailable: {storeError}</p>}

      <div className="stitch-projects-heading">
        <div>
          <h1>Projects ({isLoading ? '—' : projectError ? 'Unavailable' : projects?.length ?? 0})</h1>
          <p>Operational register of store counters, beauty rooms, and renovation deliverables.</p>
        </div>
        <Link className="stitch-create-project" to="/projects/new">+ Create Project</Link>
      </div>

      <section className="stitch-projects-filters" aria-label="Search and Filters">
        <div className="stitch-projects-search-row">
          <label>
            <span aria-hidden="true" className="material-symbols-outlined">search</span>
            <input
              aria-label="Search by Project Number, Store, Brand, or Mall..."
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by Project Number, Store, Brand, or Mall..."
              value={query}
            />
          </label>
          <button aria-expanded={isFiltersOpen} onClick={() => setIsFiltersOpen((open) => !open)} type="button">
            <span className="material-symbols-outlined">tune</span>Filters
          </button>
        </div>

        {isFiltersOpen && (
          <div className="stitch-projects-filter-grid">
            <SelectField label="Project Status" value={status} onChange={setStatus}>
              <option value="Active">Active</option><option value="All">All Statuses</option>
              {statuses.slice(1).map((value) => <option key={value} value={value}>{value}</option>)}
            </SelectField>
            <SelectField label="Brand" value={brand} onChange={setBrand}>
              <option value="All">All Brands</option>
              {brandOptions.map((value) => <option key={value}>{value}</option>)}
            </SelectField>
            <SelectField label="Mall" value={mall} onChange={setMall}>
              <option value="All">All Malls</option>
              {mallOptions.map((value) => <option key={value}>{value}</option>)}
            </SelectField>
            <SelectField label="Store" value={store} onChange={setStore}>
              <option value="All">All Stores</option>
              {storeOptions.map(({ project, storeName }) => <option key={project.storeId} value={project.storeId}>{storeName}</option>)}
            </SelectField>
            <SelectField label="Nature" value={nature} onChange={setNature}>
              <option value="All">All Natures</option>
              {natures.map((value) => <option key={value}>{value}</option>)}
            </SelectField>
            <SelectField label="Category" value={category} onChange={setCategory}>
              <option value="Permanent Counter">Permanent Counter</option>
              <option value="All">All Categories</option>
              {categories.slice(1).map((value) => <option key={value}>{value}</option>)}
            </SelectField>
            <SelectField label="Counter Type" value={counterType} onChange={setCounterType}>
              <option value="All">All Counter Types</option>
              {counterOptions.map((value) => <option key={value}>{value}</option>)}
            </SelectField>
            <SelectField label="Responsible Designer" value={designer} onChange={setDesigner}>
              <option value="All">All Designers</option>
              <option value="unassigned">Unassigned</option>
              <option value="assigned">Assigned</option>
            </SelectField>
            <label className="stitch-project-filter">
              <span>Opening Date Range</span>
              <input
                aria-label="Opening Date Range"
                onChange={(event) => setOpeningDateRange(event.target.value)}
                placeholder="YYYY-MM-DD – YYYY-MM-DD"
                value={openingDateRange}
              />
            </label>
            <label className="stitch-project-filter">
              <span>Created Date Range</span>
              <input
                aria-label="Created Date Range"
                onChange={(event) => setCreatedDateRange(event.target.value)}
                placeholder="YYYY-MM-DD – YYYY-MM-DD"
                value={createdDateRange}
              />
            </label>
          </div>
        )}

        {rangeError && <p className="inline-error" role="alert">{rangeError}</p>}
        <div className="stitch-projects-active-filters">
          <span>Active filters:</span>
          {status !== 'All' && <button type="button" onClick={() => setStatus('All')}>Status: {status} <b>×</b></button>}
          {category !== 'All' && <button type="button" onClick={() => setCategory('All')}>Category: {category} <b>×</b></button>}
          {brand !== 'All' && <button type="button" onClick={() => setBrand('All')}>Brand: {brand} <b>×</b></button>}
          {mall !== 'All' && <button type="button" onClick={() => setMall('All')}>Mall: {mall} <b>×</b></button>}
          {store !== 'All' && <button type="button" onClick={() => setStore('All')}>Store: {storeOptions.find((row) => row.project.storeId === store)?.storeName ?? store} <b>×</b></button>}
          {nature !== 'All' && <button type="button" onClick={() => setNature('All')}>Nature: {nature} <b>×</b></button>}
          {counterType !== 'All' && <button type="button" onClick={() => setCounterType('All')}>Counter Type: {counterType} <b>×</b></button>}
          {designer !== 'All' && <button type="button" onClick={() => setDesigner('All')}>Designer: {designer === 'assigned' ? 'Assigned' : 'Unassigned'} <b>×</b></button>}
          {(query || openingDateRange || createdDateRange) && <button type="button" onClick={() => {
            setQuery('')
            setOpeningDateRange('')
            setCreatedDateRange('')
          }}>Search / date range <b>×</b></button>}
          <button className="stitch-clear-filters" type="button" onClick={reset}>Clear all</button>
        </div>
      </section>

      <section className="stitch-projects-table-card" aria-label="Projects Register Table">
        {isLoading && <div className="state-block">Loading Projects…</div>}
        {!isLoading && !projectError && filteredRows.length === 0 && (
          <div className="empty-state">
            <h2>{rows.length ? 'No projects match your current filters' : 'No Projects recorded'}</h2>
            <p>{rows.length ? 'Adjust the search or filters to see matching Projects.' : 'Projects created in this workspace will appear here.'}</p>
            {rows.length > 0 && <button className="button button-secondary button-small" type="button" onClick={reset}>Reset filters</button>}
          </div>
        )}
        {!isLoading && !projectError && filteredRows.length > 0 && (
          <>
            <div className="stitch-projects-table-scroll" role="region" aria-label="Projects register table; scroll horizontally to view all columns" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    <th>Project Number</th><th>Store</th><th>Project Nature · Category</th>
                    <th>Counter Type</th><th>Opening Date</th><th>Responsible Designer</th>
                    <th>Project Status</th><th>Created Date</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map(({ project, storeName, natureName, categoryName, counterTypeName, designerName }) => (
                    <tr key={project.id}>
                      <td><Link to={`/projects/${encodeURIComponent(project.id)}`}>{project.projectNumber}</Link></td>
                      <td className="stitch-project-store" title={`Store ID: ${project.storeId}`}>{storeName}</td>
                      <td><span>{natureName}</span><small>{categoryName}</small></td>
                      <td className={counterTypeName === '—' ? 'stitch-muted' : ''}>{counterTypeName}</td>
                      <td>{formatDate(project.openingDate)}</td>
                      <td className={designerName === 'Unassigned' ? 'stitch-unassigned' : ''} title={project.responsibleDesignerId ?? undefined}>{designerName}</td>
                      <td><StatusBadge kind="project" value={project.status} /></td>
                      <td className="stitch-created-date">{formatDate(project.createdAt)}</td>
                      <td className="stitch-project-actions">
                        <Link to={`/projects/${encodeURIComponent(project.id)}`}>Open Project</Link>
                        <button aria-label="More actions are not available" disabled title="Additional Project actions are not available yet" type="button">⋯</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="stitch-projects-footer">
              <div>
                <p>Showing {(visiblePage - 1) * pageSize + 1}–{Math.min(visiblePage * pageSize, filteredRows.length)} of {filteredRows.length} projects</p>
                <small>Records are loaded from the current workspace API.</small>
              </div>
              <nav aria-label="Pagination">
                <button disabled={visiblePage === 1} onClick={() => setCurrentPage((page) => page - 1)} type="button">Previous</button>
                <button className="active" aria-current="page" type="button">{visiblePage}</button>
                <button disabled={visiblePage >= pageCount} onClick={() => setCurrentPage((page) => page + 1)} type="button">Next</button>
              </nav>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
