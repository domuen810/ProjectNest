import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PaginatedWorkspaceTable, TableText } from '../../components/WorkspaceTable'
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
          <PaginatedWorkspaceTable label={title} columns={ [['Name', 'name'], [idLabel, 'code'], ['Status', 'status']] }
            rows={entries.map((entry) => (
              <tr key={entry.id}>
                <td><strong><TableText value={entry.name} /></strong></td>
                <td><code><TableText value={entry.code} identifier /></code></td>
                <td className={entry.isActive ? 'workspace-active-text' : undefined}>{entry.isActive ? 'Active' : 'Inactive'}</td>
              </tr>
            ))}
          />
        )}
      </section>
    )
  }

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="Work management / Reference records"
        title="Business directory"
        actions={<Link className="button button-secondary" to="/stores">View Stores</Link>}
      />

      {isLoading && <div className="state-block">Loading directory…</div>}
      {error && <div className="alert alert-error" role="alert">Directory could not be loaded: {error}</div>}
      {!isLoading && !error && (
        <>
          <div className="split-panels workspace-register-card">
            <DirectoryTable title="Brands" entries={brands} idLabel="Brand Code" />
            <DirectoryTable title="Malls" entries={malls} idLabel="Mall Code" />
          </div>
          <Link className="text-link" to="/contacts">View saved contacts →</Link>
          {stores.length > 0 && (
            <section className="panel workspace-register-card">
              <div className="panel-toolbar">
                <h2>Store locations</h2>
                <span className="count-chip">{stores.length} Stores</span>
              </div>
              <PaginatedWorkspaceTable label="Store locations" columns={ [['Brand', 'name'], ['Mall', 'name'], ['Store status', 'status']] }
                rows={stores.map((store) => (
                  <tr key={store.id}>
                    <td><TableText value={store.brandName} /></td>
                    <td><TableText value={store.mallName} /></td>
                    <td><StatusBadge kind="store" value={store.status} /></td>
                  </tr>
                ))}
              />
            </section>
          )}
        </>
      )}
    </div>
  )
}
