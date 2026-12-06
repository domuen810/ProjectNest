import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useIdentity } from '../features/identity/IdentityContext'
import {
  fetchIdentityUsers,
  fetchProjects,
  fetchStores,
  fetchSurveyWorkspace,
  getErrorMessage,
  RECORD_COUNTS_CHANGED_EVENT,
} from '../lib/api'

type CountState = { count: number | null; error: string | null }
type NavigationCounts = Record<string, CountState>

const navigation = [
  { to: '/', label: 'Overview', icon: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>, status: '' },
  { to: '/projects', label: 'Projects', icon: <><path d="M3 6h7l2 2h9v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M3 8V6a2 2 0 0 1 2-2h5" /></>, status: 'Live' },
  { to: '/stores', label: 'Stores', icon: <><path d="M4 10v10h16V10M3 10l2-6h14l2 6" /><path d="M3 10c0 3 4 3 4 0 0 3 5 3 5 0 0 3 5 3 5 0 0 3 4 3 4 0M9 20v-6h6v6" /></>, status: 'Live' },
  { to: '/directory', label: 'Brands & Malls', icon: <><path d="M3 21h18M5 21V5h10v16M15 10h4v11M8 8h1M11 8h1M8 12h1M11 12h1M8 16h1M11 16h1" /></>, status: 'Preview' },
  { to: '/contacts', label: 'Contacts', icon: <><circle cx="12" cy="8" r="3" /><path d="M5 20a7 7 0 0 1 14 0M4 3h16v18H4z" /></>, status: 'Preview' },
  { to: '/surveys', label: 'Site surveys', icon: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z" /><circle cx="12" cy="10" r="2" /></>, status: 'Live' },
  { to: '/drawings', label: 'Drawings', icon: <><path d="M5 3h9l5 5v13H5zM14 3v6h5M8 15l3-3 3 3 2-2M8 18h8" /></>, status: 'Preview' },
  { to: '/production', label: 'Production', icon: <><path d="M3 21V10l6 3V9l6 4V5h4l2 16zM3 21h18M7 17h1M11 17h1M15 17h1" /></>, status: 'Preview' },
  { to: '/organization', label: 'Users & access', icon: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v1" /></>, status: 'Live' },
  { to: '/future', label: 'Later phases', icon: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>, status: 'Future' },
]

const pageNames: Record<string, string> = {
  '/': 'Overview',
  '/projects': 'Projects',
  '/projects/new': 'Create project',
  '/stores': 'Stores',
  '/directory': 'Brands & Malls',
  '/contacts': 'Contacts',
  '/surveys': 'Site surveys',
  '/drawings': 'Drawings',
  '/production': 'Production',
  '/organization': 'Users & access',
  '/future': 'Later phases',
}

export default function AppShell() {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const { user, signOut } = useIdentity()
  const location = useLocation()
  const [counts, setCounts] = useState<NavigationCounts>({})
  const canManageUsers = Boolean(user?.permissions.includes('identity.users.manage'))

  useEffect(() => {
    let active = true
    let controller: AbortController | undefined

    async function refreshCounts() {
      controller?.abort()
      const requestController = new AbortController()
      controller = requestController
      const requests: [string, Promise<number>][] = [
        ['/projects', fetchProjects(requestController.signal).then((items) => items.length)],
        ['/stores', fetchStores(requestController.signal).then((items) => items.length)],
        ['/surveys', fetchSurveyWorkspace({}, requestController.signal).then((result) => result.workOrders.length)],
      ]
      if (canManageUsers) {
        requests.push(['/organization', fetchIdentityUsers(requestController.signal).then((items) => items.length)])
      }

      setCounts(Object.fromEntries(requests.map(([path]) => [path, { count: null, error: null }])))
      const results = await Promise.allSettled(requests.map(([, request]) => request))
      if (!active || requestController.signal.aborted) return
      setCounts(Object.fromEntries(results.map((result, index) => [
        requests[index][0],
        result.status === 'fulfilled'
          ? { count: result.value, error: null }
          : { count: null, error: getErrorMessage(result.reason) },
      ])))
    }

    void refreshCounts()
    const refresh = () => void refreshCounts()
    window.addEventListener(RECORD_COUNTS_CHANGED_EVENT, refresh)
    window.addEventListener('focus', refresh)
    return () => {
      active = false
      controller?.abort()
      window.removeEventListener(RECORD_COUNTS_CHANGED_EVENT, refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [canManageUsers, location.pathname, user?.id])
  const pageName =
    location.pathname.startsWith('/projects/') && location.pathname !== '/projects/new'
      ? 'Project record'
      : pageNames[location.pathname] ?? 'ProjectNest'
  const visibleNavigation = navigation
    .filter((item) =>
      item.to !== '/organization' || user?.permissions.includes('identity.users.manage'))

  return (
    <div className="app-shell">
      {isMenuOpen && (
        <button
          className="sidebar-scrim"
          type="button"
          aria-label="Close navigation"
          onClick={() => setIsMenuOpen(false)}
        />
      )}
      <aside className={`sidebar ${isMenuOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <span className="brand-symbol" aria-hidden="true"><i /><i /><i /></span>
          <span><strong>ProjectNest</strong><small>Operations workspace</small></span>
          <button className="sidebar-close" type="button" onClick={() => setIsMenuOpen(false)} aria-label="Close menu">×</button>
        </div>

        <nav className="side-navigation" aria-label="Main navigation">
          {visibleNavigation.map((item) => (
            <NavLink
              className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
              end={item.to === '/'}
              key={item.to}
              onClick={() => setIsMenuOpen(false)}
              to={item.to}
            >
              <svg className="nav-mark" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                {item.icon}
              </svg>
              <span className="nav-link-text">{item.label}</span>
              {item.status === 'Live' ? (
                <span
                  aria-label={counts[item.to]?.error
                    ? `${item.label} count unavailable: ${counts[item.to].error}`
                    : counts[item.to]?.count == null ? `${item.label} count loading` : `${counts[item.to].count} records`}
                  className={`nav-status ${counts[item.to]?.error ? '' : 'nav-status-live'}`}
                  title={counts[item.to]?.error
                    ? `Unable to load count: ${counts[item.to].error}`
                    : `Total ${item.label}${item.to === '/surveys' ? ' work orders' : ''}`}
                >
                  {counts[item.to]?.error ? 'Error' : counts[item.to]?.count ?? '…'}
                </span>
              ) : item.status && (
                <span className={`nav-status ${item.status === 'Future' ? 'nav-status-future' : ''}`}>{item.status}</span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="api-indicator"><span className="api-indicator-dot" /><span><strong>Connected modules</strong><small>Identity · Projects · Stores · Surveys</small></span></div>
          <p>Drawings and Production remain previews until their APIs are available.</p>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <button className="menu-toggle" type="button" onClick={() => setIsMenuOpen(true)} aria-label="Open navigation">
            <span /><span /><span />
          </button>
          <div className="breadcrumb"><span>ProjectNest</span><i>/</i><strong>{pageName}</strong></div>
          <div className="topbar-meta">
            <span className="topbar-user">{user?.name}</span>
            <button
              className="button button-secondary button-small"
              type="button"
              onClick={() => {
                setLogoutError(null)
                void signOut().catch((error: unknown) => setLogoutError(
                  error instanceof Error ? error.message : 'Unable to sign out.',
                ))
              }}
            >
              Sign out
            </button>
          </div>
        </header>
        {logoutError && <p className="inline-error" role="alert">{logoutError}</p>}
        <main className="main-content"><Outlet /></main>
      </div>
    </div>
  )
}
