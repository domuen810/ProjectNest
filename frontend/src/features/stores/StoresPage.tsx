import { Fragment, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { PaginatedWorkspaceTable, TableActions, WorkspaceTable, workspacePageSize } from '../../components/WorkspaceTable'
import { createStore, fetchProjectBrands, fetchProjectMalls, fetchStores, getApiErrorMessages, getErrorMessage, updateStoreIdentity } from '../../lib/api'
import type { Store, ProjectBrandOption } from '../../types'
import { useIdentity } from '../identity/IdentityContext'
import { directoryRequest } from '../directory/directoryRequest'
import '../directory/directory-register.css'
import './stores.css'

const statuses = ['Pre-Opening', 'Open', 'Closed']
const types = ['Permanent Counter', 'Independent Beauty Room']
type LinkedProject = { id: string; storeId: string; projectNumber: string; projectNature: number; projectCategory: number; openingDate: string; status: number }

function badge(value: string, tone: string) {
  return <span className={'directory-state ' + tone}>{value || '—'}</span>
}

function storeStatus(status: number) {
  return badge(statuses[status], ['is-pending', 'is-active', ''][status])
}

function StoreDetails({ store, location, projects }: { store: Store; location: string; projects: LinkedProject[] }) {
  return <section className="directory-details" aria-label={'Store Details — ' + store.storeCode}>
    <h3>Store Details — {store.storeCode}</h3>
    <dl>
      <div><dt>Brand</dt><dd>{store.brandName}</dd></div>
      <div><dt>Mall</dt><dd>{location}</dd></div>
      <div><dt>Store Status</dt><dd>{storeStatus(store.status)}</dd></div>
      <div><dt>Store Type</dt><dd>{types[store.storeType ?? -1] ?? '—'}</dd></div>
    </dl>
    <h4>Linked Projects ({projects.length})</h4>
    <PaginatedWorkspaceTable label="Linked Projects" columns={[
      ['Project Number', 'project-id'], ['Nature', 'category'], ['Category', 'category'],
      ['Opening Date', 'date'], ['Project Status', 'status'],
    ]} rows={projects.map(project => <tr key={project.id}>
      <td><Link to={'/projects/' + encodeURIComponent(project.id)}>{project.projectNumber}</Link></td>
      <td>{['New', 'Renovation'][project.projectNature] ?? '—'}</td>
      <td>{types[project.projectCategory] ?? '—'}</td>
      <td>{project.openingDate || '—'}</td>
      <td>{badge(['Active', 'Paused', 'Cancelled', 'Completed'][project.status], ['is-active', 'is-pending', '', ''][project.status])}</td>
    </tr>)} />
  </section>
}

function options(entries: [string, string][]) {
  return Array.from(new Map(entries)).sort((a, b) => a[1].localeCompare(b[1]))
    .map(([id, name]) => <option key={id} value={id}>{name}</option>)
}

export default function StoresPage() {
  const { user } = useIdentity()
  const manage = user?.permissions.includes('directory.manage')
  const [stores, setStores] = useState<Store[]>([])
  const [projects, setProjects] = useState<LinkedProject[]>([])
  const [references, setReferences] = useState<ProjectBrandOption[][]>([])
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [cities, setCities] = useState(new Map<string, string>())
  const [brand, setBrand] = useState('')
  const [mall, setMall] = useState('')
  const [projectId, setProjectId] = useState('')
  const [requested, setRequested] = useState(1)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [preview, setPreview] = useState('')
  const [editor, setEditor] = useState<Store | 'new'>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    directoryRequest<{ id: string; city: string }[]>('/api/malls', signal)
      .then(rows => { if (!signal.aborted) setCities(new Map(rows.map(row => [row.id, row.city]))) })
      .catch(reason => { if (!signal.aborted) setError(getErrorMessage(reason)) })
    Promise.all([fetchStores(signal), directoryRequest<LinkedProject[]>('/api/projects/register', signal)])
      .then(([rows, links]) => {
        if (signal.aborted) return
        setStores([...rows].sort((a, b) => (a.storeCode ?? '').localeCompare(b.storeCode ?? '')))
        setProjects([...links].sort((a, b) => a.projectNumber.localeCompare(b.projectNumber)))
      }).catch(reason => { if (!signal.aborted) setError(getErrorMessage(reason)) })
      .finally(() => { if (!signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [version])

  useEffect(() => {
    if (editor !== 'new') return
    const controller = new AbortController()
    Promise.all([fetchProjectBrands(controller.signal), fetchProjectMalls(controller.signal)])
      .then(rows => { if (!controller.signal.aborted) setReferences(rows) })
      .catch(reason => { if (!controller.signal.aborted) setError(getErrorMessage(reason)) })
    return () => controller.abort()
  }, [editor])

  function previewCode(form: HTMLFormElement) {
    const fields = new FormData(form)
    const brandCode = references[0]?.find(item => item.id === fields.get('brandId'))?.code
    const mallCode = references[1]?.find(item => item.id === fields.get('mallId'))?.code
    const shop = String(fields.get('shopNumber') ?? '').trim().toUpperCase()
    setPreview(brandCode && mallCode && shop ? [brandCode, mallCode, shop].join('-') : '')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor || busy) return
    const data = new FormData(event.currentTarget)
    const identity = { shopNumber: String(data.get('shopNumber')).trim(), storeType: Number(data.get('storeType')) as 0 | 1 }
    setBusy(true)
    setError('')
    try {
      const response = editor === 'new' ? await createStore({
        ...identity, brandId: String(data.get('brandId')), mallId: String(data.get('mallId')), status: Number(data.get('status')) as 0 | 1,
      }) : await updateStoreIdentity(editor.id, identity)
      if (!response.ok) {
        setError((await getApiErrorMessages(response)).join(' '))
        return
      }
      setEditor(undefined)
      setVersion(value => value + 1)
    } catch (reason) {
      setError(getErrorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  async function changeStatus(store: Store) {
    const next = store.status === 1 ? 2 : 1
    if (!window.confirm('Change ' + store.storeCode + ' to ' + statuses[next] + '?')) return
    setBusy(true)
    setError('')
    try {
      await directoryRequest('/api/stores/' + encodeURIComponent(store.id) + '/status', undefined, { status: next })
      setVersion(value => value + 1)
    } catch (reason) {
      setError(getErrorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  const linked = new Map<string, LinkedProject[]>()
  for (const project of projects) {
    const rows = linked.get(project.storeId) ?? []
    rows.push(project)
    linked.set(project.storeId, rows)
  }
  const location = (store: Store) => [store.mallName, cities.get(store.mallId)].filter(Boolean).join(' · ')
  const linkedOptions = stores.flatMap(row => linked.get(row.id) ?? [])
  const matches = stores.filter(store => {
    const numbers = linked.get(store.id)?.map(project => project.projectNumber) ?? []
    return (!brand || store.brandId === brand) && (!mall || store.mallId === mall) &&
      (!projectId || linked.get(store.id)?.some(project => project.id === projectId)) &&
      (!status || String(store.status) === status) &&
      [store.storeCode, store.brandName, location(store), store.shopNumber, ...numbers].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  })

  const pages = Math.max(1, Math.ceil(matches.length / workspacePageSize))
  const page = Math.min(requested, pages)
  const visible = matches.slice((page - 1) * workspacePageSize, page * workspacePageSize)
  function goTo(value: number) {
    setRequested(value)
    setExpanded(new Set())
  }
  function toggle(id: string, open: boolean) {
    const next = new Set(expanded)
    if (open) next.add(id)
    else next.delete(id)
    setExpanded(next)
  }

  return <div className="directory-register stores-register">
    <div className="directory-heading">
      <div className="workspace-register-heading">
        <h2 className="workspace-register-title">Stores</h2>
        {!loading && <span className="workspace-record-count" role="status" aria-label="Stores count">{matches.length}</span>}
      </div>
      {manage && <button className="button button-primary" disabled={busy} onClick={() => { setPreview(''); setEditor('new') }}>
        <span className="material-symbols-outlined" aria-hidden="true">add</span>Create Store</button>}
    </div>
    {error && !editor && <p role="alert">{error}</p>}
    <section className="workspace-register-card directory-filters" onChange={() => goTo(1)}>
      <label><span className="material-symbols-outlined" aria-hidden="true">search</span>
        <input type="search" aria-label="Search stores" placeholder="Search by code, shop, Brand, Mall, city or Project…"
          value={query} onChange={event => setQuery(event.target.value)} /></label>
      <select aria-label="Filter by Brand" value={brand} onChange={event => setBrand(event.target.value)}>
        <option value="">All Brands</option>{options(stores.map(row => [row.brandId, row.brandName]))}
      </select>
      <select aria-label="Filter by Mall or City" value={mall} onChange={event => setMall(event.target.value)}>
        <option value="">All Malls / Cities</option>{options(stores.map(row => [row.mallId, location(row)]))}
      </select>
      <select aria-label="Filter by Store Status" value={status} onChange={event => setStatus(event.target.value)}>
        <option value="">All Store Statuses</option>
        {statuses.map((name, index) => <option key={name} value={index}>{name}</option>)}
      </select>
      <select aria-label="Filter by Linked Project" value={projectId} onChange={event => setProjectId(event.target.value)}>
        <option value="">All Linked Projects</option>
        {options(linkedOptions.map(item => [item.id, item.projectNumber]))}
      </select>
    </section>
    <section className="workspace-list-card">
      <WorkspaceTable label="Stores" columns={[
        ['Store Code','store-id'], ['Brand','name'], ['Mall','name'], ['Shop Number','code'], ['Status','status'], ['Actions','actions'],
      ]}>
        {visible.map(store => {
          const open = expanded.has(store.id)
          const code = store.storeCode ?? '—'
          return <Fragment key={store.id}>
            <tr className="store-row" aria-expanded={open} onClick={event => {
              if (event.target instanceof Element && !event.target.closest('button, a, .directory-menu')) toggle(store.id, !open)
            }}>
              <td><button className="store-disclosure" aria-expanded={open} onClick={() => toggle(store.id, !open)}>
                <span className="material-symbols-outlined" aria-hidden="true">{open ? 'expand_more' : 'chevron_right'}</span>
                {code}</button></td>
              <td title={store.brandName}>{store.brandName}</td><td title={store.mallName}>{store.mallName}</td>
              <td>{store.shopNumber || '—'}</td><td>{storeStatus(store.status)}</td>
              <td className="workspace-list-actions-cell"><TableActions variant="directory" label={code}>
                <button onClick={() => toggle(store.id, true)}>View Details</button>
                {manage && <button disabled={busy} onClick={() => setEditor(store)}>Edit</button>}
                {manage && <button disabled={busy} onClick={() => void changeStatus(store)}>
                  {['Mark as Open','Close Store','Reopen'][store.status]}</button>}
              </TableActions></td>
            </tr>
            {open && <tr className="store-expanded"><td colSpan={6}>
              <StoreDetails store={store} location={location(store)} projects={linked.get(store.id) ?? []} />
            </td></tr>}
          </Fragment>
        })}
      </WorkspaceTable>
      <div className="workspace-list-footer workspace-table-pager">
        <span role="status">{loading ? 'Loading stores…' : matches.length ? `Showing ${visible.length} of ${matches.length}` :
          stores.length ? 'No matching stores.' : 'No stores recorded.'}</span>
        {pages > 1 && <nav aria-label="Stores pagination">
          <button aria-label="Previous" disabled={page === 1} onClick={() => goTo(page - 1)}>‹</button>
          {Array.from({ length: pages }, (_, i) => <button key={i} aria-current={page === i + 1 ? 'page' : undefined}
            onClick={() => goTo(i + 1)}>{i + 1}</button>)}
          <button aria-label="Next" disabled={page === pages} onClick={() => goTo(page + 1)}>›</button>
        </nav>}
      </div>
    </section>
    {editor && manage && <dialog className="directory-dialog" aria-labelledby="store-heading" onCancel={event => {
      event.preventDefault()
      if (!busy) setEditor(undefined)
    }} ref={node => { if (node && !node.open) node.showModal() }}>
      <form onSubmit={save} onChange={event => {
        if (editor === 'new') previewCode(event.currentTarget)
      }}>
      <h3 id="store-heading">{editor === 'new' ? 'Create Store' : 'Edit Store'}</h3>
      {error && <p role="alert">{error}</p>}
      {editor !== 'new' && <dl><dt>Store Code</dt><dd>{editor.storeCode}</dd>
        <dt>Brand</dt><dd>{editor.brandName}</dd><dt>Mall</dt><dd>{editor.mallName}</dd></dl>}
        {editor === 'new' && ['Brand', 'Mall'].map((name, index) => <label key={name}>{name}
          <select required name={name.toLowerCase() + 'Id'}><option value="">Select {name}</option>
            {references[index]?.map(item => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}
          </select></label>)}
        <label>Shop Number<input required name="shopNumber" defaultValue={editor === 'new' ? '' : editor.shopNumber ?? ''} /></label>
        {editor === 'new' && preview && <small role="status">Store Code · {preview}</small>}
        <label>Store Type<select required name="storeType" defaultValue={editor === 'new' ? '' : editor.storeType ?? ''}>
          <option value="">Select type</option>
          {types.map((name, index) => <option key={name} value={index}>{name}</option>)}
        </select></label>
        {editor === 'new' && <label>Status<select name="status"><option value="0">Pre-Opening</option><option value="1">Open</option></select></label>}
      <footer><button disabled={busy} type="button" onClick={() => setEditor(undefined)}>Cancel</button>
      <button disabled={busy} type="submit">{editor === 'new' ? 'Create Store' : 'Save'}</button></footer>
    </form></dialog>}
  </div>
}
