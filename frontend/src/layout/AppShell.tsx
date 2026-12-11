import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useIdentity } from '../features/identity/IdentityContext'
import {
  fetchIdentityUsers,
  fetchDrawingRevisions,
  fetchProjects,
  fetchProductionOrders,
  fetchStores,
  fetchSurveyWorkspace,
  getErrorMessage,
  RECORD_COUNTS_CHANGED_EVENT,
} from '../lib/api'

type CountState = { count: number | null; error: string | null }
type NavigationCounts = Record<string, CountState>

const navigationGroups = [
  {
    label: '',
    items: [
      { to: '/', label: 'Overview', icon: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>, status: '' },
      { to: '/projects', label: 'Projects', icon: <><path d="M3 6h7l2 2h9v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M3 8V6a2 2 0 0 1 2-2h5" /></>, status: 'Live' },
      { to: '/surveys', label: 'Surveys', icon: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z" /><circle cx="12" cy="10" r="2" /></>, status: 'Live' },
      { to: '/drawings', label: 'Drawings', icon: <><path d="M5 3h9l5 5v13H5zM14 3v6h5M8 15l3-3 3 3 2-2M8 18h8" /></>, status: 'Live' },
      { to: '/production', label: 'Production', icon: <><path d="M3 21V10l6 3V9l6 4V5h4l2 16zM3 21h18M7 17h1M11 17h1M15 17h1" /></>, status: 'Live' },
      { to: '/stores', label: 'Reference Data', icon: <><path d="M3 21h18M5 21V5h10v16M15 10h4v11M8 8h1M11 8h1M8 12h1M11 12h1M8 16h1M11 16h1" /></>, status: 'Live' },
    ],
  },
]
const pageNames: Record<string, string> = {
  '/': 'Company Portfolio Overview',
  '/projects': 'Projects',
  '/projects/new': 'Create Project',
  '/stores': 'Reference Data / Stores',
  '/directory': 'Brands & Malls',
  '/contacts': 'Contacts',
  '/surveys': 'Global Surveys Register',
  '/drawings': 'Project Drawings',
  '/production': 'Global Production Register',
  '/organization': 'Users & access',
  '/organization/new': 'Invite User',
  '/future': 'Later phases',
}

export default function AppShell() {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const { user, signOut } = useIdentity()
  const location = useLocation()
  const [counts, setCounts] = useState<NavigationCounts>({})
  const canManageUsers = Boolean(user?.permissions.includes('identity.users.manage'))
  const stitchPage = [
    '/',
    '/projects',
    '/projects/new',
    '/project',
    '/stores',
    '/brands',
    '/brands/new',
    '/malls',
    '/malls/new',
    '/contacts',
    '/contacts/new',
    '/surveys',
    '/drawings',
    '/drawings/new',
    '/production',
    '/organization',
    '/organization/new',
  ].includes(location.pathname)
    || /^\/projects\/[^/]+$/.test(location.pathname)
    || /^\/surveys\/work-orders\/[^/]+$/.test(location.pathname)
    || /^\/production\/[^/]+$/.test(location.pathname)

  useEffect(() => {
    if (stitchPage) return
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
        ['/drawings', fetchDrawingRevisions(undefined, requestController.signal).then((items) => items.length)],
        ['/production', fetchProductionOrders(undefined, requestController.signal).then((items) => items.length)],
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
  }, [canManageUsers, location.pathname, stitchPage, user?.id])
  const pageName =
    location.pathname.startsWith('/projects/') && location.pathname !== '/projects/new'
      ? 'Project record'
      : location.pathname.startsWith('/surveys/work-orders/')
        ? 'Survey Work Order Detail'
        : location.pathname === '/drawings/new'
          ? 'Create Drawing Revision'
          : location.pathname.startsWith('/production/')
            ? 'Production Order'
            : pageNames[location.pathname] ?? 'ProjectNest'
  if (stitchPage) {
    return <Outlet />
  }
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
      <aside className={`sidebar stitch-sidebar ${isMenuOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <span className="brand-symbol" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path d="M4 20h16M6 20V9l6-5 6 5v11M9 20v-6h6v6M9 10h6" />
            </svg>
          </span>
          <span><strong>ProjectNest</strong><small>Project Workspace</small></span>
          <button className="sidebar-close" type="button" onClick={() => setIsMenuOpen(false)} aria-label="Close menu">×</button>
        </div>

        <nav className="side-navigation" aria-label="Main navigation">
          {navigationGroups.map((group) => {
            const items = group.items.filter((item) =>
              item.to !== '/organization' || user?.permissions.includes('identity.users.manage'))
            if (items.length === 0) return null
            return (
              <section className="nav-section" key={group.label || 'primary'}>
                {group.label && <p className="nav-section-heading">{group.label}</p>}
                {items.map((item) => (
                  <NavLink
                    aria-label={item.to === '/surveys' ? 'Site surveys' : undefined}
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
                    {item.status === 'Live' && counts[item.to] && (
                      <span
                        aria-label={counts[item.to].error
                          ? `${item.label} count unavailable: ${counts[item.to].error}`
                          : undefined}
                        className="visually-hidden"
                      >
                        {counts[item.to].error
                          ? ` count unavailable: ${counts[item.to].error}`
                          : counts[item.to].count == null
                            ? ' count loading'
                            : ` ${counts[item.to].count} records`}
                      </span>
                    )}
                    {item.status === 'Future' && <span className="visually-hidden"> Future</span>}
                  </NavLink>
                ))}
              </section>
            )
          })}
          {canManageUsers && (
            <NavLink
              className={({ isActive }) => `nav-link stitch-admin-link ${isActive ? 'nav-link-active' : ''}`}
              onClick={() => setIsMenuOpen(false)}
              to="/organization"
            >
              <svg className="nav-mark" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="8" r="3" /><path d="M5 21v-2a7 7 0 0 1 14 0v2M4 3h16v18H4z" /></svg>
              <span className="nav-link-text">Administration</span>
              <span className="visually-hidden">{counts['/organization']?.count == null ? ' count loading' : ` ${counts['/organization'].count} records`}</span>
            </NavLink>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <span className="sidebar-user-avatar" aria-hidden="true">{(user?.name ?? 'PN').slice(0, 2).toUpperCase()}</span>
            <span><strong>{user?.name ?? 'Workspace member'}</strong><small>{user?.systemRoleCodes?.join(' · ') || 'Workspace member'}</small></span>
          </div>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <button className="menu-toggle" type="button" onClick={() => setIsMenuOpen(true)} aria-label="Open navigation">
            <span /><span /><span />
          </button>
          <div className="breadcrumb"><strong>{pageName}</strong></div>
          <div className="topbar-meta">
            <button className="stitch-icon-button" aria-label="Notifications" type="button">
              <span className="material-symbols-outlined" aria-hidden="true">notifications</span>
            </button>
            <button className="stitch-icon-button" aria-label="Help" type="button">
              <span className="material-symbols-outlined" aria-hidden="true">help_outline</span>
            </button>
            <button
              className="stitch-avatar-button"
              aria-label={`Signed in as ${user?.name}. Sign out`}
              onClick={() => {
                setLogoutError(null)
                void signOut().catch((error: unknown) => setLogoutError(
                  error instanceof Error ? error.message : 'Unable to sign out.',
                ))
              }}
              type="button"
            >
              {(user?.name ?? 'PN').slice(0, 2).toUpperCase()}
            </button>
          </div>
        </header>
        {logoutError && <p className="inline-error" role="alert">{logoutError}</p>}
        <main className="main-content"><Outlet /></main>
      </div>
    </div>
  )
}
