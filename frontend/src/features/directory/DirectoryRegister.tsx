import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PaginatedWorkspaceTable, TableActions, WorkspaceTable, workspacePageSize, type WorkspaceColumn } from '../../components/WorkspaceTable'
import { getErrorMessage } from '../../lib/api'
import { useIdentity } from '../identity/IdentityContext'
import { directoryRequest as request } from './directoryRequest'
import './directory-register.css'

type Kind = 'brand' | 'mall'
type Entry = {
  id: string
  name: string
  code: string
  city?: string
  address?: string
  siteAccess?: string
  codeLocked: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string
}
type Resources = {
  files: { id: string; originalFileName: string; fileSize: number }[]
  stores: string[]
  contacts: { name: string; isActive: boolean; position: string; email: string; phone: string }[]
}
type Action = { row: Entry; mode: 'Edit' | 'Activate' | 'Deactivate' }

function Status({ row }: { row: Entry }) {
  return <span className={'directory-state ' + (row.isActive ? 'is-active' : '')}>{row.isActive ? 'Active' : 'Inactive'}</span>
}

function fieldsFor(kind: Kind) {
  const label = kind === 'mall' ? 'Mall' : 'Brand'
  const fields: ['name' | 'code' | 'city' | 'address', string][] = [['name', label + ' Name'], ['code', label + ' Code']]
  if (kind === 'mall') fields.push(['city', 'City'], ['address', 'Address'])
  return fields
}

function DirectoryDialog({ action, kind, close, saved }: {
  action?: Action
  kind: Kind
  close: () => void
  saved: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [record, setRecord] = useState<Entry>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const creating = !action
  const editing = creating || action.mode === 'Edit'
  const label = kind === 'mall' ? 'Mall' : 'Brand'
  const url = '/api/' + kind + 's' + (action ? '/' + encodeURIComponent(action.row.id) : '')
  const locked = kind === 'mall' && record?.codeLocked
  useEffect(() => {
    const controller = new AbortController()
    const modal = ref.current!
    modal.showModal()
    if (action && editing) request<Entry>(url, controller.signal).then(value => {
      if (!controller.signal.aborted) setRecord(value)
    }).catch(reason => { if (!controller.signal.aborted) setError(getErrorMessage(reason)) })
    return () => { controller.abort(); modal.close() }
  }, [url, editing, action])

  async function submit(form: HTMLFormElement) {
    if (busy || (action && editing && !record)) return
    setBusy(true)
    setError('')
    const fields = Object.fromEntries(Array.from(new FormData(form), ([name, value]) => [name, String(value).trim()]))
    try {
      if (creating) await request(url, undefined, fields, undefined, 'POST')
      else if (editing && record) await request(url, undefined, { code: record.code, ...fields })
      else await request(url + '/status', undefined, { isActive: !action.row.isActive })
      saved()
    } catch (reason) {
      setError(getErrorMessage(reason))
      setBusy(false)
    }
  }

  return <dialog ref={ref} className="directory-dialog" aria-labelledby="directory-title"
    onCancel={event => { event.preventDefault(); if (!busy) close() }}>
    <form onSubmit={event => { event.preventDefault(); void submit(event.currentTarget) }}>
      <h3 id="directory-title">{action?.mode ?? 'Create'} {label}{editing ? '' : '?'}</h3>
      {action && editing && !record && !error && <p role="status">Loading…</p>}
      {editing && (creating || record) && <>
        {fieldsFor(kind).map(([key, caption]) => key === 'code' && locked ?
          <dl key={key}><dt>{caption}</dt><dd>{record?.code}</dd></dl> :
          <label key={key}>{caption}<input required name={key} defaultValue={record?.[key]}
            onInput={event => { if (key === 'code') event.currentTarget.value = event.currentTarget.value.toUpperCase() }} /></label>)}
        {kind === 'mall' && <label>Site Access &amp; Construction Hours<input name="siteAccess" defaultValue={record?.siteAccess ?? ''} /></label>}
        {locked && <dl><dt>Code locked</dt><dd>Already referenced</dd></dl>}
      </>}
      {action && !editing && <dl><dt>{label}</dt><dd>{action.row.name}</dd></dl>}
      {error && <p role="alert">{error}</p>}
      <footer><button type="button" disabled={busy} onClick={close}>Cancel</button>
        {(creating || !editing || record) && <button type="submit" disabled={busy}>{creating ? 'Create ' + label : editing ? 'Save Changes' : action.mode}</button>}
      </footer>
    </form>
  </dialog>
}

function Details({ url, kind, edit, scroll }: { url: string; kind: Kind; edit?: (row: Entry) => void; scroll: boolean }) {
  const [result, setResult] = useState<[Entry, Resources]>()
  const [error, setError] = useState('')
  const panel = useRef<HTMLElement>(null)
  const label = kind === 'mall' ? 'Mall' : 'Brand'
  useEffect(() => {
    const controller = new AbortController()
    Promise.all([request<Entry>(url, controller.signal), request<Resources>(url + '/resources', controller.signal)])
      .then(data => { if (!controller.signal.aborted) setResult(data) })
      .catch(reason => { if (!controller.signal.aborted) setError(getErrorMessage(reason)) })
    return () => controller.abort()
  }, [url])
  useEffect(() => {
    if (result && scroll) panel.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }, [result, scroll])
  if (error) return <p role="alert">Unable to load details. {error}</p>
  if (!result) return <p role="status">Loading…</p>
  const [row, resources] = result
  return <section id="directory-details" ref={panel} className="workspace-register-card directory-details">
    <div className="directory-heading"><h3>{label} Details — {row.name}</h3><Status row={row} />
      {edit && <button className="button button-secondary" onClick={() => edit(row)}>Edit</button>}</div>
    <dl>{fieldsFor(kind).map(([key, caption]) => <div key={key}><dt>{caption}</dt><dd>{row[key]}</dd></div>)}
      <div><dt>Created At</dt><dd>{new Date(row.createdAt).toLocaleString()}</dd></div>
      <div><dt>Updated At</dt><dd>{new Date(row.updatedAt).toLocaleString()}</dd></div>
    </dl>
    <h4>{kind === 'mall' ? 'Site Access & Reference Files' : 'Brand Guidelines & Spec Files'}</h4>
    <div className="directory-files">
      {kind === 'mall' && <div>{row.siteAccess || 'No site access instructions.'}</div>}
      {resources.files.map(file => <a key={file.id} href={url + '/files/' + file.id} download={file.originalFileName}>
        <span className="material-symbols-outlined" aria-hidden="true">description</span>
        {file.originalFileName} <span>{Math.ceil(file.fileSize / 1024)} KB</span></a>)}
      {!resources.files.length && <p>No files attached.</p>}
    </div>
    <p>Linked Stores · {resources.stores.join(', ') || 'None'}</p>
    <h4>{label} Contacts</h4>
    <PaginatedWorkspaceTable label={label + ' Contacts'} columns={[
      ['Contact', 'name'], ['Title / Role', 'category'], ['Email', 'contact'], ['Phone', 'contact'],
    ]} rows={resources.contacts.length ? resources.contacts.map((contact, index) =>
      <tr key={index}><td>{contact.name}{!contact.isActive && ' (inactive)'}</td>
        <td>{contact.position || '—'}</td><td>{contact.email || '—'}</td><td>{contact.phone || '—'}</td></tr>) :
      [<tr key="empty"><td colSpan={4}>No contacts recorded.</td></tr>]} />
  </section>
}

export default function DirectoryRegister({ kind, creating = false }: { kind: Kind; creating?: boolean }) {
  const navigate = useNavigate()
  const { user } = useIdentity()
  const canManage = user?.permissions.includes('directory.manage')
  const [rows, setRows] = useState<Entry[]>()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [selected, setSelected] = useState<string>()
  const [action, setAction] = useState<Action>()
  const [requested, setRequested] = useState(1)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const label = kind === 'brand' ? 'Brand' : 'Mall'
  const title = label + 's'
  const url = '/api/' + kind + 's'
  useEffect(() => {
    const controller = new AbortController()
    request<Entry[]>(url, controller.signal).then(value => {
      if (!controller.signal.aborted) setRows(value)
    }).catch(reason => { if (!controller.signal.aborted) setError(getErrorMessage(reason)) })
    return () => controller.abort()
  }, [url, version])
  const fields = fieldsFor(kind)
  const columns: WorkspaceColumn[] = fields.map(([key, name]) => [name, key === 'address' ? 'description' : key === 'code' ? 'code' : 'name'])
  const term = query.trim().toLocaleLowerCase()
  const matches = (rows ?? []).filter(row =>
    (status === 'all' || row.isActive === (status === 'Active')) &&
    fields.some(([key]) => row[key]?.toLocaleLowerCase().includes(term)))
  const pages = Math.ceil(matches.length / workspacePageSize)
  const page = Math.max(1, Math.min(requested, pages))
  const visible = matches.slice((page - 1) * workspacePageSize, page * workspacePageSize)
  const current = visible.find(row => row.id === selected) ?? visible[0]
  const placeholder = kind === 'brand' ? 'Search by Brand Name or Brand Code...' : 'Search by Mall Name, Code, City or Address...'
  return <div className="directory-register" data-directory={kind}>
    <div className="directory-heading">
      <div className="workspace-register-heading"><h2 className="workspace-register-title">{title}</h2>
        {rows && <span className="workspace-record-count" role="status" aria-label={title + ' count'}>{matches.length}</span>}
      </div>
      {canManage && <Link className="button button-primary" to={'/' + kind + 's/new'}>
        <span className="material-symbols-outlined" aria-hidden="true">add</span>Create {label}</Link>}
    </div>
    <section className="workspace-register-card directory-filters">
      <label><span className="material-symbols-outlined" aria-hidden="true">search</span>
        <input type="search" aria-label={placeholder} placeholder={placeholder} value={query}
          onChange={event => { setQuery(event.target.value); setRequested(1) }} /></label>
      <select aria-label="Filter by Status" value={status} onChange={event => { setStatus(event.target.value); setRequested(1) }}>
        <option value="all">All Statuses</option><option>Active</option><option>Inactive</option>
      </select>
    </section>
    <section className="workspace-list-card">
      <WorkspaceTable label={title} columns={[...columns, ['Status', 'status'], ['Actions', 'actions']]}>
        {visible.map(row => <tr key={row.id}>
          {fields.map(([key]) => <td key={key} title={row[key]}>{row[key]}</td>)}
          <td><Status row={row} /></td>
          <td className="workspace-list-actions-cell"><TableActions variant="directory" label={row.name}>
            <button onClick={() => {
              if (current.id === row.id) document.getElementById('directory-details')?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
              setSelected(row.id)
            }}>View Details</button>
            {canManage && <button onClick={() => setAction({ row, mode: 'Edit' })}>Edit</button>}
            {canManage && <button onClick={() => setAction({ row, mode: row.isActive ? 'Deactivate' : 'Activate' })}>
              {row.isActive ? 'Deactivate' : 'Activate'}</button>}
          </TableActions></td>
        </tr>)}
      </WorkspaceTable>
      <div className="workspace-list-footer workspace-table-pager">
        <span role="status">{error ? 'Unable to load ' + title.toLowerCase() + '. ' + error : !rows ? 'Loading…' :
          matches.length ? `Showing ${visible.length} of ${matches.length}` : 'No matching ' + title.toLowerCase() + '.'}</span>
        {pages > 1 && <nav aria-label={title + ' pagination'}>
          <button aria-label="Previous" disabled={page === 1} onClick={() => setRequested(page - 1)}>‹</button>
          <span>{page} / {pages}</span>
          <button aria-label="Next" disabled={page === pages} onClick={() => setRequested(page + 1)}>›</button>
        </nav>}
      </div>
    </section>
    {current && <Details key={current.id + ':' + version} url={url + '/' + encodeURIComponent(current.id)} kind={kind}
      scroll={selected === current.id} edit={canManage ? row => setAction({ row, mode: 'Edit' }) : undefined} />}
    {creating && canManage && <DirectoryDialog kind={kind} close={() => navigate('/' + kind + 's', { replace: true })}
      saved={() => { setVersion(value => value + 1); navigate('/' + kind + 's', { replace: true }) }} />}
    {action && canManage && <DirectoryDialog action={action} kind={kind} close={() => setAction(undefined)}
      saved={() => { setAction(undefined); setRows(undefined); setError(''); setVersion(version + 1) }} />}
  </div>
}
