import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PaginatedWorkspaceTable, TableActions, workspacePageSize } from '../../components/WorkspaceTable'
import { useIdentity } from '../identity/IdentityContext'
import { getErrorMessage } from '../../lib/api'
import { directoryRequest } from './directoryRequest'
import './directory-register.css'

type Contact = {
  id: string
  name: string
  phone: string | null
  email: string | null
  position: string | null
  brandId: string | null
  association: string
  isActive: boolean
}
type ContactAction = { contact: Contact; mode: 'View' | 'Edit' | 'Activate' | 'Deactivate' }
const fields = [['name', 'Full Name'], ['position', 'Position'], ['phone', 'Phone'], ['email', 'Email']] as const
const owner = (contact: Contact) => (contact.brandId ? 'Brand · ' : 'Mall · ') + contact.association
const status = (contact: Contact) => contact.isActive ? 'Active' : 'Inactive'

type Reference = { id: string; name: string; code: string }

function ContactAssociation() {
  const [options, setOptions] = useState<Reference[][]>()
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    Promise.all(['brands', 'malls'].map(kind =>
      directoryRequest<Reference[]>('/api/project-reference/' + kind, controller.signal)
    )).then(rows => {
      if (!controller.signal.aborted) setOptions(rows)
    }).catch(reason => {
      if (!controller.signal.aborted) setError(getErrorMessage(reason))
    })
    return () => controller.abort()
  }, [])
  return <>
    <label>Association<select name="owner" required defaultValue="">
      <option value="">{options ? 'Select brand or mall' : 'Loading…'}</option>
      {options?.map((rows, index) => {
        const kind = index === 0 ? 'Brand' : 'Mall'
        return <optgroup key={kind} label={kind}>
          {rows.map(row => <option key={row.id} value={kind.toLowerCase() + ':' + row.id}>{row.name} · {row.code}</option>)}
        </optgroup>
      })}
    </select></label>
    {error && <p role="alert">{error}</p>}
  </>
}

function ContactDialog({ action, close, saved }: {
  action?: ContactAction
  close: () => void
  saved: (contact: Contact) => void
}) {
  const mode = action?.mode ?? 'Add'
  const contact = action?.contact
  const ref = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  async function save(form: HTMLFormElement) {
    if (mode === 'View' || busy) return
    const values = new FormData(form)
    const value = (name: string) => String(values.get(name) ?? '').trim()
    const editing = mode === 'Edit'
    const [kind, id] = value('owner').split(':')
    const data = !contact ? {
      name: value('name'), email: value('email') || null, phone: value('phone') || null,
      position: value('position') || null, [kind + 'Id']: id,
    } : editing ? { name: value('name'), position: value('position'), phone: value('phone'), email: value('email') || null }
      : { isActive: !contact.isActive }
    setBusy(true)
    setError('')
    try {
      const token = await directoryRequest<{ requestToken: string }>('/api/directory/antiforgery')
      const path = !contact ? '/api/contacts' : '/api/contacts/' + encodeURIComponent(contact.id) + (editing ? '' : '/status')
      const updated = await directoryRequest<Contact>(path, undefined, data, { RequestVerificationToken: token.requestToken }, contact ? 'PUT' : 'POST')
      saved(contact ? { ...contact, ...updated } : updated)
    } catch (reason) {
      setError(getErrorMessage(reason))
      setBusy(false)
    }
  }
  return <dialog ref={ref} className="directory-dialog" aria-labelledby="contact-title"
    onCancel={event => { event.preventDefault(); if (!busy) close() }}>
    <form onSubmit={event => { event.preventDefault(); void save(event.currentTarget) }}>
      <h3 id="contact-title">{mode === 'View' ? 'Contact Details' : mode + ' Contact'}</h3>
      {contact ? <dl>
        {mode === 'View' && fields.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{contact[key] ?? '—'}</dd></div>)}
        {mode !== 'View' && mode !== 'Edit' && <div><dt>Contact</dt><dd>{contact.name}</dd></div>}
        <div><dt>Association</dt><dd>{owner(contact)}</dd></div>
        {mode === 'View' && <div><dt>Status</dt><dd>{status(contact)}</dd></div>}
      </dl> : <ContactAssociation />}
      {(!contact || mode === 'Edit') && fields.map(([key, label]) => <label key={key}>{label}
        <input name={key} required={key === 'name'} defaultValue={contact?.[key] ?? ''}
          type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'} />
      </label>)}
      {error && <p role="alert">{error}</p>}
      <footer><button type="button" disabled={busy} onClick={close}>{mode === 'View' ? 'Close' : 'Cancel'}</button>
        {mode !== 'View' && <button type="submit" disabled={busy}>{mode === 'Edit' ? 'Save Changes' : mode}</button>}
      </footer>
    </form>
  </dialog>
}

export default function ContactRegister({ creating = false }: { creating?: boolean }) {
  const navigate = useNavigate()
  const returnToList = () => navigate('/contacts', { replace: true })
  const { user } = useIdentity()
  const manage = user?.permissions.includes('directory.manage')
  const [contacts, setContacts] = useState<Contact[]>()
  const [query, setQuery] = useState('')
  const [position, setPosition] = useState('')
  const [association, setAssociation] = useState('')
  const [state, setState] = useState('')
  const [action, setAction] = useState<ContactAction>()
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    directoryRequest<Contact[]>('/api/contacts', controller.signal)
      .then(rows => { if (!controller.signal.aborted) setContacts(rows) })
      .catch(reason => { if (!controller.signal.aborted) setError(getErrorMessage(reason)) })
    return () => controller.abort()
  }, [])
  const records = contacts ?? []
  const term = query.trim().toLocaleLowerCase()
  const matches = records.filter(c => (!position || position === c.position) &&
    (!association || association === c.association) && (!state || state === status(c)) &&
    (!term || [c.name, c.phone, c.email, c.association].some(value => value?.toLocaleLowerCase().includes(term))))
  function options(key: 'position' | 'association') {
    return [...new Set(records.map(c => c[key]).filter(Boolean))].sort().map(value => <option key={value}>{value}</option>)
  }
  return <div className="directory-register">
    <div className="directory-heading">
      <div className="workspace-register-heading"><h2 className="workspace-register-title">Saved Contacts</h2>
        {contacts && <span className="workspace-record-count" role="status" aria-label="Saved Contacts count">{matches.length}</span>}</div>
      {manage && <Link className="button button-primary" to="/contacts/new">
        <span className="material-symbols-outlined" aria-hidden="true">add</span>Add Contact</Link>}
    </div>
    <section className="workspace-register-card directory-filters contact-filters">
      <label><span className="material-symbols-outlined" aria-hidden="true">search</span>
        <input type="search" aria-label="Search contacts" placeholder="Search by Name, Phone, Email, Mall, or Brand..."
          value={query} onChange={event => setQuery(event.target.value)} /></label>
      <select aria-label="Filter by Position" value={position} onChange={event => setPosition(event.target.value)}>
        <option value="">All Positions</option>{options('position')}</select>
      <select aria-label="Filter by Mall or Brand" value={association} onChange={event => setAssociation(event.target.value)}>
        <option value="">All Associations</option>{options('association')}</select>
      <select aria-label="Filter by Status" value={state} onChange={event => setState(event.target.value)}>
        <option value="">All Statuses</option><option>Active</option><option>Inactive</option></select>
    </section>
    <section className="workspace-list-card">
      <PaginatedWorkspaceTable key={JSON.stringify([query, position, association, state])} label="Saved Contacts"
        columns={[['Name','name'], ['Position','category'], ['Phone','contact'], ['Email','contact'],
          ['Association','description'], ['Status','status'], ['Actions','actions']]}
        rows={matches.map(contact => {
          const change = contact.isActive ? 'Deactivate' : 'Activate'
          return <tr key={contact.id}>
            <td><button className="contact-name" onClick={() => setAction({ contact, mode: 'View' })}>{contact.name}</button></td>
            <td>{contact.position || '—'}</td><td>{contact.phone || '—'}</td><td>{contact.email || '—'}</td>
            <td>{owner(contact)}</td><td><span className={'directory-state ' + (contact.isActive ? 'is-active' : '')}>{status(contact)}</span></td>
            <td className="workspace-list-actions-cell"><TableActions variant="directory" label={contact.name}>
              <button onClick={() => setAction({ contact, mode: 'View' })}>View Details</button>
              {manage && <button onClick={() => setAction({ contact, mode: 'Edit' })}>Edit</button>}
              {manage && <button onClick={() => setAction({ contact, mode: change })}>{change}</button>}
            </TableActions></td>
          </tr>
        })} />
      {matches.length <= workspacePageSize && <div className="workspace-list-footer" role="status">
        {error ? 'Unable to load Saved Contacts. ' + error : !contacts ? 'Loading…' :
          matches.length ? `Showing ${matches.length} of ${matches.length}` : 'No matching contacts.'}
      </div>}
    </section>
    {creating && manage && <ContactDialog close={returnToList} saved={returnToList} />}
    {action && (manage || action.mode === 'View') && <ContactDialog action={action} close={() => setAction(undefined)} saved={updated => {
      const next = records.map(c => c.id === updated.id ? updated : c)
      if (!next.some(c => c.position === position)) setPosition('')
      if (!next.some(c => c.association === association)) setAssociation('')
      setContacts(next)
      setAction(undefined)
    }} />}
  </div>
}
