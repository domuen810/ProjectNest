import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import PageHeading from '../../components/PageHeading'
import StatusBadge from '../../components/StatusBadge'
import { fetchStores, getErrorMessage } from '../../lib/api'
import type { Store } from '../../types'

type DirectoryEntry = {
  id: string
  name: string
  stores: number
}

function groupDirectory(stores: Store[], key: 'brand' | 'mall'): DirectoryEntry[] {
  const groups = new Map<string, DirectoryEntry>()
  for (const store of stores) {
    const id = key === 'brand' ? store.brandId : store.mallId
    const name = key === 'brand' ? store.brandName : store.mallName
    const current = groups.get(id)
    if (current) current.stores += 1
    else groups.set(id, { id, name, stores: 1 })
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export default function DirectoryPage() {
  const [stores, setStores] = useState<Store[]>([])
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        setStores(await fetchStores(controller.signal))
      } catch (loadError: unknown) {
        if (!controller.signal.aborted) setError(getErrorMessage(loadError))
      } finally {
        if (!controller.signal.aborted) setIsLoading(false)
      }
    }

    void load()
    return () => controller.abort()
  }, [])

  const brands = useMemo(() => groupDirectory(stores, 'brand'), [stores])
  const malls = useMemo(() => groupDirectory(stores, 'mall'), [stores])

  function DirectoryTable({ title, entries, idLabel }: {
    title: string
    entries: DirectoryEntry[]
    idLabel: string
  }) {
    return (
      <section className="panel" aria-label={`${title} directory`}>
        <div className="panel-toolbar">
          <div><h2>{title}</h2><p>Distinct records derived from existing Stores</p></div>
          <span className="count-chip">{entries.length} {title.toLowerCase()}</span>
        </div>
        {entries.length === 0 ? (
          <div className="empty-state compact-empty">
            <p>No {title.toLowerCase()} are represented by current Store records.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table data-table--directory">
              <thead><tr><th>Name</th><th>{idLabel}</th><th>Stores</th></tr></thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td><strong>{entry.name}</strong></td>
                    <td><code>{entry.id}</code></td>
                    <td>{entry.stores}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    )
  }

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="Work management / Reference records"
        title="Business directory"
        description="Brand and Mall names are shown from Store relationships; standalone catalog APIs are not available."
        actions={<Link className="button button-secondary" to="/stores">View Stores</Link>}
      />

      {isLoading && <div className="state-block">Loading directory from Store records…</div>}
      {error && <div className="alert alert-error" role="alert">Directory could not be loaded: {error}</div>}
      {!isLoading && !error && (
        <>
          <div className="directory-intro">
            <div>
              <p className="eyebrow">Relationship model</p>
              <h2>One Brand and one Mall per Store</h2>
              <p>Stores represent a Brand location in a Mall. A Store may have multiple Projects over time.</p>
            </div>
            <span className="directory-relationship" aria-hidden="true">Brand <b>↔</b> Mall <b>→</b> Store</span>
          </div>
          <div className="split-panels">
            <DirectoryTable title="Brands" entries={brands} idLabel="Brand ID" />
            <DirectoryTable title="Malls" entries={malls} idLabel="Mall ID" />
          </div>
          <section className="panel contact-preview">
            <div className="panel-toolbar">
              <div><p className="eyebrow">MVP reference data</p><h2>Saved contacts</h2></div>
              <span className="module-badge badge-preview">API preview</span>
            </div>
            <div className="contact-preview-body">
              <div className="empty-state-mark" aria-hidden="true">C</div>
              <div>
                <h3>Reusable Brand and Mall contacts</h3>
                <p>
                  The MVP defines SavedContact records belonging to either a Brand or a Mall. The current backend has no contact list or management endpoint, so no contact records are fabricated here.
                </p>
                <Link className="text-link" to="/contacts">View contact workflow preview <span aria-hidden="true">→</span></Link>
              </div>
            </div>
          </section>
          {stores.length > 0 && (
            <section className="panel">
              <div className="panel-toolbar">
                <div><p className="eyebrow">Live source records</p><h2>Store locations</h2></div>
                <span className="count-chip">{stores.length} Stores</span>
              </div>
              <div className="table-scroll">
                <table className="data-table data-table--store-locations">
                  <thead><tr><th>Brand</th><th>Mall</th><th>Store status</th></tr></thead>
                  <tbody>
                    {stores.map((store) => (
                      <tr key={store.id}>
                        <td>{store.brandName}</td>
                        <td>{store.mallName}</td>
                        <td><StatusBadge kind="store" value={store.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
