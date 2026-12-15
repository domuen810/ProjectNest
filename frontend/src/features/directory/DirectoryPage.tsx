import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PageHeading from '../../components/PageHeading'
import StatusBadge from '../../components/StatusBadge'
import { fetchDirectory, fetchStores, getErrorMessage } from '../../lib/api'
import type { Store } from '../../types'

type DirectoryEntry = { id: string; name: string; code: string; isActive: boolean }

export default function DirectoryPage() {
  const [brands, setBrands] = useState<DirectoryEntry[]>([])
  const [malls, setMalls] = useState<DirectoryEntry[]>([])
  const [stores, setStores] = useState<Store[]>([])
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const [stores, brands, malls] = await Promise.all([
          fetchStores(controller.signal),
          fetchDirectory('brands', controller.signal),
          fetchDirectory('malls', controller.signal),
        ])
        setStores(stores)
        setBrands(brands)
        setMalls(malls)
      } catch (loadError: unknown) {
        if (!controller.signal.aborted) setError(getErrorMessage(loadError))
      } finally {
        if (!controller.signal.aborted) setIsLoading(false)
      }
    }

    void load()
    return () => controller.abort()
  }, [])

  function DirectoryTable({ title, entries, idLabel }: {
    title: string
    entries: DirectoryEntry[]
    idLabel: string
  }) {
    return (
      <section className="panel" aria-label={`${title} directory`}>
        <div className="panel-toolbar">
          <div><h2>{title}</h2><p><Link to={`/${title.toLowerCase()}`}>Open register</Link></p></div>
          <span className="count-chip">{entries.length} {title.toLowerCase()}</span>
        </div>
        {entries.length === 0 ? (
          <div className="empty-state compact-empty">
            <p>No {title.toLowerCase()} recorded.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table data-table--directory">
              <thead><tr><th>Name</th><th>{idLabel}</th><th>Status</th></tr></thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td><strong>{entry.name}</strong></td>
                    <td><code>{entry.code}</code></td>
                    <td>{entry.isActive ? 'Active' : 'Inactive'}</td>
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
        description="All Brands and Malls, including those without a Store."
        actions={<Link className="button button-secondary" to="/stores">View Stores</Link>}
      />

      {isLoading && <div className="state-block">Loading directory…</div>}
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
            <DirectoryTable title="Brands" entries={brands} idLabel="Brand Code" />
            <DirectoryTable title="Malls" entries={malls} idLabel="Mall Code" />
          </div>
          <Link className="text-link" to="/contacts">View saved contacts →</Link>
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
