import './register.css'
import { useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { projectLinks } from '../../components/ProjectTabs'
import RegisterTitle from '../../components/RegisterTitle'
import { TableActions, TableText, WorkspaceTable, workspacePageSize, type WorkspaceColumn } from '../../components/WorkspaceTable'
import { fetchRegister } from '../../lib/api'
import type { RegisterProject } from '../../types'
import { useIdentity } from '../identity/IdentityContext'
import { can, drawingStages, label as formatStage, Load, revisionUrl } from '../workflow/shared'

const fields = [
  ['approval', 'Design Approval', 'All approvals'],
  ['stage', 'Drawing Stage', 'All stages'],
  ['brand', 'Brand', 'All brands'],
  ['mall', 'Mall', 'All malls'],
  ['designer', 'Designer', 'All designers'],
] as const
const panel = 'bg-surface-container-lowest border border-outline-variant rounded-xl'
const input = panel + ' w-full text-body-md text-on-surface focus:ring-1 focus:ring-zinc-800 focus:border-zinc-800'
const primary = 'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-on-primary text-label-lg hover:bg-[#dc2626] hover:text-white'
const secondary = panel + ' px-3 py-1.5 text-label-md hover:bg-zinc-100 disabled:opacity-40'
const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '')
const stageOptions = drawingStages.map(([stage, name]) => ({ value: formatStage(stage), name }))
const columns: readonly WorkspaceColumn[] = [
  ['Proj. No.', 'project-id'], ['Designer', 'person'], ['APPROVAL', 'status'],
  ...stageOptions.map(({ name }) => [name, 'revision'] as const), ['Actions', 'actions'],
]

export default function DrawingRegister() {
  return <Load load={signal => fetchRegister(undefined, signal)}>{records => <Register records={records} />}</Load>
}

function Register({ records }: { records: RegisterProject[] }) {
  const { user } = useIdentity()
  const projects = records.map(p => ({
    id: p.id, number: p.projectNumber, brand: p.brandNameSnapshot, mall: p.mallNameSnapshot,
    designer: p.responsibleDesignerName || 'Unassigned', approval: p.approval ? 'Approved' : 'Pending',
    revisions: drawingStages.map(([key]) => p.currentDrawings.find(d => d.stage === key)?.revisionNumber),
    editable: can(user, p, 'drawings'), created: p.createdAt ?? '',
  })).sort((a,b) => b.created.localeCompare(a.created))
  const editable = projects.filter(p => p.editable)
  const [params, setParams] = useSearchParams()
  const registerSearch = params.toString()
  const returnState = { drawingRegister: registerSearch ? `/drawings?${registerSearch}` : '/drawings' }
  const [expanded, setExpanded] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()
  const query = normalize(params.get('q')?.trim() ?? '')
  const filtered = projects.filter(project =>
    normalize([project.number, project.brand, project.mall, project.designer].join(' ')).includes(query)
    && fields.every(([key]) => {
      const value = params.get(key)
      if (!value) return true
      if (key !== 'stage') return project[key] === value
      return value === 'No revisions' ? !project.revisions.some(Boolean) :
        Boolean(project.revisions[stageOptions.findIndex(stage => stage.value === value)])
    }))
  const pages = Math.ceil(filtered.length / workspacePageSize)
  const page = Math.max(1, Math.min(pages, Math.floor(Number(params.get('page'))) || 1))
  const offset = (page - 1) * workspacePageSize
  const rows = filtered.slice(offset, offset + workspacePageSize)
  function update(key: string, value: string) {
    const next = new URLSearchParams(params)
    next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  return <>
    <div className="flex items-center justify-between gap-2">
      <RegisterTitle title="Drawings" count={filtered.length} as="h2" />
      <button disabled={!editable.length} className={primary + ' disabled:opacity-50'} onClick={() => {
        const modal = dialog.current!
        const form = modal.querySelector('form')!
        form.reset()
        form.querySelector<HTMLSelectElement>('select[name=project]')!.value = filtered.length === 1 && filtered[0].editable ? filtered[0].id : ''
        modal.showModal()
      }} aria-haspopup="dialog">
        <span className="material-symbols-outlined" aria-hidden="true">add</span>Create Project Drawing
      </button>
    </div>
    <section className={panel + ' workspace-register-card p-5 space-y-4'} aria-label="Search and filters">
      <div className="flex gap-3">
        <div className="relative flex-1">
          <span aria-hidden="true" className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant">search</span>
          <input type="search" aria-label="Search drawings" className={'form-input ' + input + ' pl-10 py-2'}
            placeholder="Search by project no., brand, mall or designer…" value={params.get('q') ?? ''}
            onChange={e => update('q', e.target.value)} />
        </div>
        <button className={secondary + ' flex items-center gap-2 aria-expanded:bg-zinc-100'} aria-expanded={expanded}
          aria-controls="drawing-filters" onClick={() => setExpanded(current => !current)}>
          <span aria-hidden="true" className="material-symbols-outlined">tune</span>Filters
        </button>
      </div>
      <div id="drawing-filters" className={expanded ? 'grid gap-3 grid-cols-2 lg:grid-cols-5' : 'hidden'}>
        {fields.map(([key, label, all]) =>
          <label key={key} className="text-label-sm text-on-surface-variant">{label}
            <select className={'form-select ' + input + ' mt-2'} value={params.get(key) ?? ''} onChange={e => update(key, e.target.value)}>
              <option value="">{all}</option>
              {key === 'stage'
                ? [...stageOptions, { value: 'No revisions', name: 'No revisions' }].map(({ value, name }) =>
                  <option key={value} value={value}>{name}</option>)
                : [...new Set(projects.map(p => p[key]))].sort().map(value => <option key={value}>{value}</option>)}
            </select>
          </label>)}
      </div>
      {(query || fields.some(([key]) => params.has(key))) &&
        <div className="flex items-center flex-wrap gap-2 text-label-md">
          {fields.map(([key, label]) => params.has(key) &&
            <button key={key} className="rounded-lg bg-zinc-100 px-2 py-1" onClick={() => update(key, '')}>
              {label}: {key === 'stage' ? stageOptions.find(stage => stage.value === params.get(key))?.name ?? params.get(key) : params.get(key)} ×
            </button>)}
          <button className="underline" onClick={() => setParams({}, { replace: true })}>Clear all</button>
        </div>}
    </section>
    <section className={panel + ' workspace-list-card overflow-hidden'} aria-label="Drawing projects">
      <WorkspaceTable label="Drawings register" columns={columns}>
          {rows.map(project => {
            const to = projectLinks(project.id).Drawings
            return <tr key={project.number} className="border-t border-outline-variant hover:bg-surface-container-low cursor-pointer"
              onClick={event => {
                if (!(event.target as Element).closest('a, button') && event.currentTarget.ownerDocument.getSelection()?.isCollapsed !== false)
                  navigate(to, { state: returnState })
              }}>
              <td className="workspace-list-regular pl-5 pr-2 py-4">
                <Link to={to} state={returnState} className="hover:underline" aria-label={project.number}>
                  <TableText value={project.number} identifier />
                </Link>
              </td>
              <td><TableText value={project.designer} /></td>
              <td className="px-2"><span className={'rounded-lg px-2.5 py-1 text-label-md ' +
                (project.approval === 'Approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800')}>{project.approval}</span></td>
              {drawingStages.map(([stage], index) => <td key={stage} className="px-2">
                {project.revisions[index] ? <TableText value={'Rev ' + project.revisions[index]} />
                  : <span className="text-zinc-400">—</span>}
              </td>)}
              <td className="workspace-list-actions-cell">
                <TableActions label={project.number}><Link to={to} state={returnState}>View Drawings</Link></TableActions>
              </td>
            </tr>
          })}
      </WorkspaceTable>
      {!rows.length ? <p role="status" className="p-8 text-center border-t border-outline-variant">{projects.length ? 'No projects match your filters.' : 'No projects yet.'}</p> :
        <div className="workspace-list-footer border-t border-outline-variant px-5 py-3.5 flex flex-wrap gap-3 items-center justify-between">
          <span role="status" className="text-body-sm text-on-surface-variant">Showing {rows.length} of {filtered.length}</span>
          <nav aria-label="Drawing pages" className="flex gap-1.5">
            <button className={secondary} type="button" aria-label="Previous" disabled={page === 1} onClick={() => update('page', String(page - 1))}>
              <span className="material-symbols-outlined pagination-arrow" aria-hidden="true">chevron_left</span>
            </button>
            {Array.from({ length: pages }, (_, i) => <button key={i} className={page === i + 1
              ? 'rounded-lg bg-zinc-200 border border-zinc-300 px-3 text-label-md font-semibold' : secondary}
              aria-current={page === i + 1 ? 'page' : undefined} onClick={() => update('page', String(i + 1))}>{i + 1}</button>)}
            <button className={secondary} type="button" aria-label="Next" disabled={page === pages} onClick={() => update('page', String(page + 1))}>
              <span className="material-symbols-outlined pagination-arrow" aria-hidden="true">chevron_right</span>
            </button>
          </nav>
        </div>}
    </section>
    <dialog ref={dialog} className="drawing-create-dialog" aria-labelledby="revision-heading">
      <form className="space-y-5" onSubmit={event => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        navigate(revisionUrl(String(data.get('project')), String(data.get('stage'))), { state: returnState })
      }}>
        <h2 id="revision-heading" className="text-title-lg font-semibold">Create Project Drawing</h2>
        <label className="block text-label-lg">Project
          <select name="project" required className={'form-select ' + input + ' mt-2'}>
            <option value="">Select project</option>
            {editable.map(p => <option key={p.id} value={p.id}>{p.number} · {p.brand} · {p.mall}</option>)}
          </select>
        </label>
        <label className="block text-label-lg">Drawing Stage
          <select name="stage" className={'form-select ' + input + ' mt-2'} defaultValue={stageOptions.find(stage => stage.value === params.get('stage'))?.value ?? stageOptions[0].value}>
            {stageOptions.map(({ value, name }) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
        <div className="drawing-create-actions">
          <button type="button" className="drawing-create-cancel" onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" className="button button-primary">Continue</button>
        </div>
      </form>
    </dialog>
  </>
}
