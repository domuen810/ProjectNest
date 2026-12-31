import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import ProjectTabs from '../../components/ProjectTabs'
import type { SurveyWorkspace } from '../../types'
import SurveyEditor from './SurveyEditor'
import { surveyPreviewUrl } from './surveyTypes'
import { cancelInWorkspace, registerRows, surveyOptions, type SurveyRow } from './surveyRegister'
import { workspacePageSize } from '../../components/WorkspaceTable'
import { fetchSurveyWorkspace } from '../../lib/api'
import SurveyActions from './SurveyActionsMenu'

export default function SurveyRegisterPage() {
  const [params] = useSearchParams()
  const projectId = params.get('projectId') || ''
  return <Register key={projectId} projectId={projectId} />
}

function Register({ projectId }: { projectId: string }) {
  const navigate = useNavigate()
  const [workspace, setWorkspace] = useState<SurveyWorkspace>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [expanded, setExpanded] = useState(false)
  const [page, setPage] = useState(1)
  const [menu, setMenu] = useState<{ row: SurveyRow; trigger: HTMLButtonElement; hover: boolean }>()
  const closeMenu = useCallback(() => setMenu(undefined), [])
  const [creation, setCreation] = useState<{ workspace: SurveyWorkspace; projectId: string }>()
  useEffect(() => {
    let disposed = false
    fetchSurveyWorkspace(projectId ? { projectId } : {}).then(data => {
      if (disposed) return
      setWorkspace(projectId ? {
        ...data,
        projects: data.projects.filter(p => p.id === projectId),
        workOrders: data.workOrders.filter(record => record.projectId === projectId),
      } : data)
    }).catch(() => { if (!disposed) setFailed(true) })
    return () => { disposed = true }
  }, [projectId, attempt])

  function openMenu(trigger: HTMLButtonElement, row: SurveyRow, hover: boolean) {
    if (menu?.trigger === trigger && hover) return
    setMenu(menu?.trigger === trigger && !menu.hover ? undefined : { trigger, row, hover })
  }

  function update(key: string, value: string) {
    setFilters(previous => ({ ...previous, [key]: value }))
    setPage(1)
    setMenu(undefined)
  }
  useEffect(() => { closeMenu() }, [page, expanded, closeMenu])
  const project = workspace?.projects[0]
  const rows = workspace ? registerRows(workspace) : []
  const options = workspace ? surveyOptions(workspace, rows) : {}
  const active = Object.entries(filters).filter(([, value]) => value.trim())
  const query = filters.search?.trim().toLocaleLowerCase()
  const matches = rows.filter(row => active.every(([key, value]) => key === 'search'
    ? [row.number, row.projectNumber, row.brand, row.mall].some(item => item.toLocaleLowerCase().includes(query))
    : row[key as keyof SurveyRow] === value))
  const pages = Math.ceil(matches.length / workspacePageSize)
  const offset = (page - 1) * workspacePageSize
  const visible = matches.slice(offset, offset + workspacePageSize)
  const first = Math.max(1, page - 2)
  const last = Math.min(pages, page + 2)
  const canCreate = workspace?.projects.some(p => p.canManageSurveys)
  const labels: Record<string, string> = { search: 'Search', plannedDate: 'Planned Date', projectId: 'Project No.',
    brand: 'Brand', mall: 'Mall', designer: 'Designer', visitStatus: 'Visit Status', visitType: 'Visit Type', report: 'Report' }
  return <div className="native-survey">
    {projectId && <div id="project-sections"><ProjectTabs projectId={projectId} project={project} active="Surveys" /></div>}
    <div>
      <main className="flex-1 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
      <div className="flex flex-col gap-1">
      <div className="workspace-register-heading">
      <h2 className="workspace-register-title">Surveys</h2>
      <span className="workspace-record-count" id="survey-count" role="status" aria-label="Surveys count" hidden={!workspace}>{matches.length}</span>
      </div>
      </div>
      <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
      <button type="button" disabled={!canCreate} hidden={!!workspace && !canCreate} id="create-survey"
        onClick={() => workspace && setCreation({ workspace, projectId: projectId || filters.projectId || '' })} aria-haspopup="dialog" className="hover:bg-[#dc2626] hover:text-white inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-on-primary text-label-lg font-label-lg transition-colors duration-150">
      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>add</span>
      <span>Create Work Order</span>
      </button>
      </div>
      </div>
      <section aria-label="Search and Filters" className="workspace-register-card bg-surface-container-lowest border border-outline-variant rounded-xl p-5 space-y-4">
      <div className="flex items-center gap-3">
      <div className="relative flex-1">
      <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant">search</span>
      <input className="form-input w-full pl-10 pr-4 py-2 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-md font-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20 transition-colors" placeholder="Search by Survey No., Project No., Brand, or Mall..." type="search" value={filters.search ?? ''} onChange={e => update('search', e.target.value)} aria-label="Search surveys" />
      </div>
      <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-label-lg font-label-lg text-on-surface hover:bg-surface-container transition-colors duration-150" id="toggle-advanced-filters" type="button">
      <span className="material-symbols-outlined" aria-hidden="true" data-icon="tune">tune</span>
      <span>Filters</span>
      </button>
      </div>
      <div id="survey-filters" hidden={!expanded} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
      <div className="flex flex-col gap-1">
      <label htmlFor="filter-visitType" className="text-label-sm font-label-sm text-on-surface-variant">Visit Type</label>
      <select id="filter-visitType" name="visitType" value={filters.visitType ?? ''} onChange={e => update('visitType', e.target.value)} className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20">
      <option value="">All Visit Types</option>
        {Array.from(options.visitType ?? []).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      </div>
      <div className="flex flex-col gap-1">
      <label htmlFor="filter-visitStatus" className="text-label-sm font-label-sm text-on-surface-variant">Visit Status</label>
      <select id="filter-visitStatus" name="visitStatus" value={filters.visitStatus ?? ''} onChange={e => update('visitStatus', e.target.value)} className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20">
      <option value="">All Visit Statuses</option>
        {Array.from(options.visitStatus ?? []).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      </div>
      <div className="flex flex-col gap-1">
      <label htmlFor="filter-plannedDate" className="text-label-sm font-label-sm text-on-surface-variant">Planned Date</label>
      <input id="filter-plannedDate" type="date" value={filters.plannedDate ?? ''} onChange={e => update('plannedDate', e.target.value)} className="form-input w-full min-w-0 px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20" />
      </div>
      <div className="flex flex-col gap-1">
      <label htmlFor="filter-brand" className="text-label-sm font-label-sm text-on-surface-variant">Brand</label>
      <select id="filter-brand" name="brand" value={filters.brand ?? ''} onChange={e => update('brand', e.target.value)} className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20">
      <option value="">All Brands</option>
        {Array.from(options.brand ?? []).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      </div>
      <div className="flex flex-col gap-1">
      <label htmlFor="filter-mall" className="text-label-sm font-label-sm text-on-surface-variant">Mall</label>
      <select id="filter-mall" name="mall" value={filters.mall ?? ''} onChange={e => update('mall', e.target.value)} className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20">
      <option value="">All Malls</option>
        {Array.from(options.mall ?? []).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      </div>
      <div className="flex flex-col gap-1">
      <label htmlFor="filter-projectId" className="text-label-sm font-label-sm text-on-surface-variant">Project No.</label>
      <select id="filter-projectId" name="projectId" value={filters.projectId ?? ''} onChange={e => update('projectId', e.target.value)} className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20">
      <option value="">All Projects</option>
        {Array.from(options.projectId ?? []).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      </div>
      <div className="flex flex-col gap-1">
      <label htmlFor="filter-designer" className="text-label-sm font-label-sm text-on-surface-variant">Designer</label>
      <select id="filter-designer" name="designer" value={filters.designer ?? ''} onChange={e => update('designer', e.target.value)} className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20">
      <option value="">All Designers</option>
        {Array.from(options.designer ?? []).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      </div>
      <div className="flex flex-col gap-1 sm:col-span-2">
      <label htmlFor="filter-report" className="text-label-sm font-label-sm text-on-surface-variant">Report</label>
      <select id="filter-report" name="report" value={filters.report ?? ''} onChange={e => update('report', e.target.value)} className="w-full px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-[#18181b] focus:ring-2 focus:ring-primary/20">
      <option value="">All Reports</option>
        {Array.from(options.report ?? []).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      </div>
      </div>
      <div id="active-chips-row" hidden={!expanded && !active.length}>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant has-[.filter-chip]:col-span-full">
      <span className="text-label-sm font-label-sm text-on-surface-variant mr-1">Active filters:</span>
      {active.map(([key, value]) => <button key={key} type="button" onClick={() => update(key, '')}
        className="filter-chip inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container text-on-surface text-label-md hover:bg-surface-container-high">
        {labels[key]}: {options[key]?.get(value) ?? value.trim()} ×
      </button>)}
      <button className="ml-2 text-label-md font-label-md text-on-surface hover:underline" id="clear-all-filters" onClick={() => { setFilters({}); setPage(1) }} type="button">Clear all</button>
      </div>
      </div>
      </div>
      </section>
      <section aria-label="Survey Work Orders Register" className="workspace-list-card bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden">
      <div className="workspace-list-frame" role="region" aria-label="Surveys"><table data-list-columns="project-id survey-id visit status date person flag actions" className="workspace-list-table w-full text-left border-collapse data-table">
      <thead>
      <tr className="bg-surface-container border-b border-outline-variant">
      <th className="px-2 py-2.5 text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Proj. No.</th>
      <th className="px-2 py-2.5 text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Survey No.</th>
      <th className="px-2 py-2.5 text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Visit Type</th>
      <th className="px-2 py-2.5 text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Status</th>
      <th className="px-2 py-2.5 text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Planned Date</th>
      <th className="px-2 py-2.5 text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Personnel</th>
      <th className="px-2 py-2.5 text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Report</th>
      <th className="px-2 py-2.5 text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider text-center whitespace-nowrap">Actions</th>
      </tr>
      </thead>
      <tbody className="divide-y divide-outline-variant">
        {visible.map(row =>           <tr key={row.id} onClick={event => {
                        const target = event.target as Element
                        if (target.closest('a, button, td:last-child') || document.getSelection()?.isCollapsed === false) return
                        event.currentTarget.querySelector('a')?.click()
                      }} className="cursor-pointer hover:bg-surface-container-low transition-colors duration-150">
          <td className="workspace-list-regular px-2 py-3 text-body-md font-body-md text-on-surface whitespace-nowrap">{row.projectNumber}</td>
          <td className="workspace-list-regular px-2 py-3 text-body-md font-body-md text-on-surface whitespace-nowrap"><a href={surveyPreviewUrl(row.id)} target="_top" className="hover:underline">{row.number}</a>{row.plannedDate || '—'}</td>
          <td className="px-2 py-3 text-body-sm font-body-sm text-on-surface whitespace-nowrap">
          <div>{row.visit}</div>
          <div className="text-on-surface-variant text-label-sm font-label-sm">{row.next}</div>
          </td>
          <td className="px-2 py-3 whitespace-nowrap">
          {row.visitStatus ? <span className={'inline-flex items-center survey-status survey-status--' + row.visitStatus.replaceAll(' ', '').toLowerCase()} title="Read-only visit status">{row.visitStatus}</span> : '—'}
          </td>
          <td className="px-2 py-3 text-body-sm font-body-sm text-on-surface-variant whitespace-nowrap">{row.personnel}</td>
          <td className="px-2 py-3 text-body-sm font-body-sm text-on-surface whitespace-nowrap"></td>
          <td className="px-2 py-3 whitespace-nowrap">
          <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-surface-container text-on-surface-variant text-label-sm font-label-sm">{row.report}</span>
          </td>
          <td className="px-2 py-3 text-center whitespace-nowrap">
          <button type="button" className="p-1.5 rounded-xl text-on-surface-variant hover:bg-surface-container" aria-controls="survey-actions" aria-label={'Actions for ' + row.number} aria-expanded={menu?.row.id === row.id}
                          onMouseEnter={event => openMenu(event.currentTarget, row, true)}
                          onMouseLeave={event => {
                            if (menu?.hover && !(event.relatedTarget instanceof Node && document.getElementById('survey-actions')?.contains(event.relatedTarget))) setMenu(undefined)
                          }}
                          onClick={event => openMenu(event.currentTarget, row, false)}>⋮</button>
          </td>
          </tr>)}
      </tbody>
      </table>
      </div>
      <div id="survey-pagination" className="workspace-list-footer flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-4 bg-surface-container-low border-t border-outline-variant">
      <span className="text-body-sm font-body-sm text-on-surface-variant">{failed ? 'Unable to load survey work orders.' : !workspace ? 'Loading…' :
        matches.length ? `Showing ${visible.length} of ${matches.length}` : 'No Survey Work Orders match your current filters'}</span>
      <div className="flex items-center gap-1.5">
      {failed && <button onClick={() => { setFailed(false); setAttempt(attempt + 1) }}>Retry</button>}
      {workspace && <>
        <button className="px-3 py-1.5 rounded-xl bg-surface-container-lowest border border-outline-variant text-label-md font-label-md text-on-surface-variant hover:bg-surface-container transition-colors" aria-label="Previous" disabled={page === 1} onClick={() => setPage(page - 1)}>
          <span aria-hidden="true" className="material-symbols-outlined pagination-arrow">chevron_left</span>
        </button>
        {Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index).map(n =>
          <button key={n} aria-current={page === n ? 'page' : undefined} onClick={() => setPage(n)}
            className={n === page ? 'px-3 py-1.5 rounded-lg text-label-md font-label-md font-semibold text-[#09090b] bg-[#e4e4e7]/75 border border-[#d4d4d8]' : 'px-3 py-1.5 rounded-xl bg-surface-container-lowest border border-outline-variant text-label-md font-label-md text-on-surface-variant hover:bg-surface-container transition-colors'}>{n}</button>)}
        <button className="px-3 py-1.5 rounded-xl bg-surface-container-lowest border border-outline-variant text-label-md font-label-md text-on-surface-variant hover:bg-surface-container transition-colors" aria-label="Next" disabled={page >= pages} onClick={() => setPage(page + 1)}>
          <span aria-hidden="true" className="material-symbols-outlined pagination-arrow">chevron_right</span>
        </button>
      </>}
      </div>
      </div>
      </section>
      </main>
      <SurveyActions menu={menu} close={closeMenu}
        onCancelled={record => setWorkspace(previous => previous && cancelInWorkspace(previous, record))} />
    </div>
    {creation && <SurveyEditor workspace={creation.workspace} target={{ mode: 'create', projectId: creation.projectId }}
      onClose={() => setCreation(undefined)} onSaved={record => navigate(surveyPreviewUrl(record.workOrder.id))} />}
  </div>
}
