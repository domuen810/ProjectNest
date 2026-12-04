import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import PageHeading from '../../components/PageHeading'
import StatusBadge from '../../components/StatusBadge'
import {
  createStore,
  fetchStores,
  getApiErrorMessages,
  getErrorMessage,
} from '../../lib/api'
import type { CreateStoreRequest, Store } from '../../types'
import { useIdentity } from '../identity/IdentityContext'

export default function StoresPage() {
  const { user } = useIdentity()
  const canManageDirectory = user?.permissions.includes('directory.manage') ?? false
  const [stores, setStores] = useState<Store[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [brandId, setBrandId] = useState('')
  const [mallId, setMallId] = useState('')
  const [status, setStatus] = useState<0 | 1>(0)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [createErrors, setCreateErrors] = useState<string[]>([])
  const [success, setSuccess] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    async function loadInitial() {
      try {
        setStores(await fetchStores(controller.signal))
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

  async function refreshStores() {
    setIsRefreshing(true)
    try {
      setStores(await fetchStores())
      setError(null)
    } catch (loadError: unknown) {
      setError(getErrorMessage(loadError))
    } finally {
      setIsLoading(false)
      setIsRefreshing(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) return

    setIsSubmitting(true)
    setCreateErrors([])
    setSuccess(null)

    const request: CreateStoreRequest = {
      brandId: brandId.trim(),
      mallId: mallId.trim(),
      status,
    }

    try {
      const response = await createStore(request)
      if (!response.ok) {
        setCreateErrors(await getApiErrorMessages(response))
        return
      }

      setBrandId('')
      setMallId('')
      setStatus(0)
      setSuccess('Store created successfully.')
      await refreshStores()
    } catch (submitError: unknown) {
      setCreateErrors([getErrorMessage(submitError)])
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="Work management / Live module"
        title="Stores"
        description="A Store is one Brand location in a Mall. Projects are created under a Store and may recur over time."
        actions={
          <>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => void refreshStores()}
              disabled={isRefreshing}
            >
              {isRefreshing ? 'Refreshing…' : 'Refresh'}
            </button>
            {canManageDirectory && <button
              className="button button-primary"
              type="button"
              onClick={() => {
                setIsCreateOpen((open) => !open)
                setCreateErrors([])
                setSuccess(null)
              }}
            >
              {isCreateOpen ? 'Close form' : 'Create Store'}
            </button>}
          </>
        }
      />

      {isCreateOpen && (
        <form className="form-card compact-form" onSubmit={handleSubmit} aria-busy={isSubmitting}>
          <div className="section-heading">
            <div><p className="eyebrow">New location</p><h2>Create Store</h2></div>
            <p className="section-note">A Store is identified by its Brand and Mall.</p>
          </div>
          <div className="field-grid field-grid-3">
            <label className="field">
              <span>Brand ID</span>
              <input value={brandId} onChange={(event) => setBrandId(event.target.value)} autoComplete="off" required />
            </label>
            <label className="field">
              <span>Mall ID</span>
              <input value={mallId} onChange={(event) => setMallId(event.target.value)} autoComplete="off" required />
            </label>
            <label className="field">
              <span>Initial status</span>
              <select value={status} onChange={(event) => setStatus(event.target.value === '1' ? 1 : 0)}>
                <option value={0}>Pre-opening</option>
                <option value={1}>Open</option>
              </select>
            </label>
          </div>
          {createErrors.length > 0 && (
            <div className="alert alert-error" role="alert">
              <strong>Store could not be created</strong>
              <ul>{createErrors.map((message, index) => <li key={`${message}-${index}`}>{message}</li>)}</ul>
            </div>
          )}
          {success && <div className="alert alert-success" role="status">{success}</div>}
          <div className="form-actions">
            <button className="button button-primary" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Creating Store…' : 'Create Store'}
            </button>
          </div>
        </form>
      )}

      <section className="panel" aria-labelledby="store-list-heading">
        <div className="panel-toolbar">
          <div>
            <h2 id="store-list-heading">Store register</h2>
            <p>{stores?.length ?? '—'} locations · Brand and Mall names from the Store API</p>
          </div>
          <Link className="text-link" to="/directory">Open business directory <span aria-hidden="true">→</span></Link>
        </div>
        {isLoading && <div className="state-block">Loading Stores…</div>}
        {error && (
          <div className="state-block state-error" role="alert">
            <strong>Stores could not be loaded</strong>
            <p>{error}</p>
            <button className="button button-secondary button-small" type="button" onClick={() => void refreshStores()}>Try again</button>
          </div>
        )}
        {isRefreshing && <p className="refresh-indicator" role="status">Refreshing Store list…</p>}
        {!isLoading && !error && stores?.length === 0 && (
          <div className="empty-state">
            <span className="empty-state-mark" aria-hidden="true">S</span>
            <h3>No Stores yet</h3>
            <p>Create a Store to establish a Brand location in a Mall.</p>
            {canManageDirectory && (
              <button className="button button-primary button-small" type="button" onClick={() => setIsCreateOpen(true)}>Create Store</button>
            )}
          </div>
        )}
        {!isLoading && !error && stores && stores.length > 0 && (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>Brand</th><th>Mall</th><th>Lifecycle</th><th>Store ID</th></tr>
              </thead>
              <tbody>
                {stores.map((store) => (
                  <tr key={store.id}>
                    <td>
                      <strong>{store.brandName}</strong>
                      <span className="table-secondary">Brand ID <code>{store.brandId}</code></span>
                    </td>
                    <td>
                      <strong>{store.mallName}</strong>
                      <span className="table-secondary">Mall ID <code>{store.mallId}</code></span>
                    </td>
                    <td><StatusBadge kind="store" value={store.status} /></td>
                    <td><code>{store.id}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="page-footnote">
        The API currently provides Store listing and creation. Store lifecycle changes and project counts by Store are not available yet.
      </p>
    </div>
  )
}
