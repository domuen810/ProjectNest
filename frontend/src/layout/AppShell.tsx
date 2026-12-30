import { ProjectWorkspace } from '../components/ProjectTabs'
import { Fragment, useEffect, useRef, useState } from 'react'
import { Link, matchPath, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import ProjectNestBrand from '../components/ProjectNestBrand'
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
  '/brands': 'Reference Data / Brands',
  '/brands/new': 'Create Brand',
  '/malls': 'Reference Data / Malls',
  '/malls/new': 'Create Mall',
  '/contacts': 'Reference Data / Saved Contacts',
  '/contacts/new': 'Add Saved Contact',
  '/surveys': 'Global Surveys Register',
  '/drawings': 'Drawings Register',
  '/production': 'Production Register',
  '/production/new': 'Create Production Order',
  '/organization': 'Users & access',
  '/organization/new': 'Create User',
  '/future': 'Later phases',
}

const referenceLinks = [
  { to: '/stores', label: 'Stores', icon: <><path d="M4 10v10h16V10M3 10l2-5h14l2 5M3 10h18M9 20v-6h6v6" /></> },
  { to: '/brands', label: 'Brands', icon: <><path d="M4 4h8l8 8-8 8-8-8z" /><circle cx="8.5" cy="8.5" r="1" /></> },
  { to: '/malls', label: 'Malls', icon: <><path d="M3 21h18M5 21V8h8v13M13 21V4h6v17M8 11h2m-2 4h2m6-7h1m-1 4h1m-1 4h1" /></> },
  { to: '/contacts', label: 'Saved Contacts', icon: <><rect x="5" y="3" width="15" height="18" rx="2" /><circle cx="12" cy="9" r="2" /><path d="M8 17v-1a4 4 0 0 1 8 0v1M3 8h4m-4 7h4" /></> },
]

const sidebarPreference = 'projectnest:sidebar-collapsed'
const desktopSidebarQuery = '(min-width: 721px)'

export default function AppShell() {
  const sidebarNavigation = useRef<HTMLElement>(null)
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia(desktopSidebarQuery).matches)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    try { return window.localStorage.getItem(sidebarPreference) === 'true' }
    catch { return false }
  })
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const { user, signOut } = useIdentity()
  const location = useLocation()
  const navigate = useNavigate()
  const [counts, setCounts] = useState<NavigationCounts>({})
  const canManageUsers = Boolean(user?.permissions.includes('identity.users.manage'))
  const referencePage = location.pathname === '/directory' || referenceLinks.some(({ to }) =>
    location.pathname === to || location.pathname.startsWith(to + '/'))
  const sidebarLabel = isDesktop
    ? `Workspace sidebar, ${isSidebarCollapsed ? 'collapsed. Press Enter or Space to expand' : 'expanded. Press Enter or Space to collapse'}.`
    : 'Workspace sidebar'

  function toggleSidebar() {
    const next = !isSidebarCollapsed
    setIsSidebarCollapsed(next)
    try { window.localStorage.setItem(sidebarPreference, String(next)) }
    catch { /* The workspace still supports collapsing when browser storage is disabled. */ }
  }

  useEffect(() => {
    const query = window.matchMedia(desktopSidebarQuery)
    const update = () => setIsDesktop(query.matches)
    query.addEventListener('change', update)
    update()
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (!isDesktop && isMenuOpen) {
      const nav = sidebarNavigation.current
      const firstLink = nav?.querySelector<HTMLAnchorElement>('a[aria-current="page"]') ??
        nav?.querySelector<HTMLAnchorElement>('a[href]')
      firstLink?.focus()
    }
  }, [isDesktop, isMenuOpen])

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
  }, [canManageUsers, user?.id])
  const projectContext = new URLSearchParams(location.search).has('projectId')
  const inProject = (location.pathname.startsWith('/projects/') && location.pathname !== '/projects/new') ||
    location.pathname === '/project' ||
    location.pathname.startsWith('/surveys/work-orders/') ||
    (projectContext && ['/drawings', '/production'].includes(location.pathname))
  const entry = useRef<string | null>(null)
  const historyKey = 'project-sidebar:' + location.key
  const modulePath = '/' + location.pathname.split('/')[1]
  const fallback = location.pathname === '/project' ? '/projects' : modulePath
  const saved = inProject && location.key !== 'default' ? sessionStorage.getItem(historyKey) : null
  const sidebarPath = inProject ? saved ?? entry.current ?? fallback : location.pathname
  useEffect(() => {
    entry.current = inProject ? sidebarPath : modulePath
    if (inProject && location.key !== 'default') sessionStorage.setItem(historyKey, sidebarPath)
  }, [inProject, sidebarPath, modulePath, historyKey, location.key])
  const contextualTitle = projectContext && (location.pathname === '/drawings' || location.pathname === '/production')
    ? location.pathname === '/drawings' ? 'Project Drawings' : 'Project Production'
    : undefined
  const pageName =
    contextualTitle ?? pageNames[location.pathname] ?? (
      location.pathname.startsWith('/projects/') || location.pathname === '/project'
      ? 'Project record'
      : location.pathname.startsWith('/surveys/work-orders/')
        ? 'Survey Work Order Detail'
        : location.pathname.startsWith('/production/')
          ? 'Production Order'
          : 'ProjectNest'
    )
  return (
    <div className={`app-shell ${isSidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      {isMenuOpen && (
        <button
          className="sidebar-scrim"
          type="button"
          aria-label="Close navigation"
          onClick={() => setIsMenuOpen(false)}
        />
      )}
      <aside
        id="workspace-sidebar"
        className={`sidebar stitch-sidebar ${isMenuOpen ? 'sidebar-open' : ''}`}
        aria-label={sidebarLabel}
        tabIndex={isDesktop ? 0 : undefined}
        onClick={(event) => {
          if (isDesktop && event.target instanceof Element &&
            !event.target.closest('a, button, .projectnest-brand, .workspace-account')) toggleSidebar()
        }}
        onKeyDown={(event) => {
          if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') &&
            !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
            const links = Array.from(sidebarNavigation.current?.querySelectorAll<HTMLAnchorElement>('a[href]') ?? [])
            const current = links.findIndex(link => link.contains(event.target as Node))
            if (current === -1 && event.target !== event.currentTarget) return
            event.preventDefault()
            const forward = event.key === 'ArrowDown'
            const next = current === -1 ? (forward ? 0 : links.length - 1) : current + (forward ? 1 : -1)
            const nextLink = links[next]
            if (!nextLink) return
            nextLink.focus()
            const destination = nextLink.getAttribute('href')!
            if (destination !== location.pathname + location.search + location.hash) void navigate(destination)
            return
          }
          if (!isDesktop || event.target !== event.currentTarget || !['Enter', ' '].includes(event.key)) return
          event.preventDefault()
          if (!event.repeat) toggleSidebar()
        }}
      >
        <div className="sidebar-brand">
          <ProjectNestBrand />
          <button className="sidebar-close" type="button" onClick={() => setIsMenuOpen(false)} aria-label="Close menu">×</button>
        </div>

        <nav ref={sidebarNavigation} className="side-navigation" aria-label="Main navigation">
          {navigationGroups.map((group) => {
            const items = group.items.filter((item) =>
              item.to !== '/organization' || user?.permissions.includes('identity.users.manage'))
            if (items.length === 0) return null
            return (
              <section className="nav-section" key={group.label || 'primary'}>
                {group.label && <p className="nav-section-heading">{group.label}</p>}
                {items.map((item) => {
                  const selected = matchPath({ path: item.to, end: item.to === '/' }, sidebarPath)
                  return <Fragment key={item.to}>
                  <Link
                    aria-label={item.to === '/surveys' ? 'Site surveys' : undefined}
                    aria-current={selected && item.to !== '/stores' ? 'page' : undefined}
                    title={isSidebarCollapsed ? item.label : undefined}
                    className={`nav-link ${selected || (item.to === '/stores' && referencePage) ? 'nav-link-active' : ''}`}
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
                  </Link>
                  {item.to === '/stores' && referencePage && (
                    <div className="sidebar-reference-links" role="group" aria-label="Reference data">
                      {referenceLinks.map(link => (
                        <NavLink key={link.to} to={link.to} onClick={() => setIsMenuOpen(false)}
                          title={isSidebarCollapsed ? link.label : undefined}
                          className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
                        >
                          <svg className="nav-mark" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                            {link.icon}
                          </svg>
                          <span className="nav-link-text">{link.label}</span>
                        </NavLink>
                      ))}
                    </div>
                  )}
                </Fragment>
                })}
              </section>
            )
          })}
          {canManageUsers && (
            <div className="sidebar-administration">
              <NavLink
                className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
                onClick={() => setIsMenuOpen(false)}
                to="/organization"
                title={isSidebarCollapsed ? 'Administration' : undefined}
              >
                <svg className="nav-mark" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="8" r="3" /><path d="M5 21v-2a7 7 0 0 1 14 0v2M4 3h16v18H4z" /></svg>
                <span className="nav-link-text">Administration</span>
                <span className="visually-hidden">{counts['/organization']?.count == null ? ' count loading' : ` ${counts['/organization'].count} records`}</span>
              </NavLink>
            </div>
          )}
        </nav>
        <div className="sidebar-account-footer">
          <details className="workspace-account" data-dismiss-on-outside>
            <summary className="stitch-avatar-button" aria-label={`Account menu for ${user?.name ?? 'workspace member'}`}>
              {(user?.name ?? 'PN').slice(0, 2).toUpperCase()}
            </summary>
            <div className="workspace-account-menu">
              <button className="button button-secondary" type="button" onClick={() => {
                setLogoutError(null)
                void signOut().catch((error: unknown) => setLogoutError(
                  error instanceof Error ? error.message : 'Unable to sign out.',
                ))
              }}>Log out</button>
            </div>
          </details>
        </div>
      </aside>

      <div className="workspace">
        {!isDesktop && <header className="topbar workspace-mobile-header">
            <button className="menu-toggle" type="button" onClick={() => setIsMenuOpen(true)} aria-label="Open navigation"
              aria-expanded={isMenuOpen} aria-controls="workspace-sidebar">
              <span /><span /><span />
            </button>
            <ProjectNestBrand />
        </header>}
        {logoutError && <p className="inline-error" role="alert">{logoutError}</p>}
        <main className="main-content" aria-label={pageName}><ProjectWorkspace><Outlet /></ProjectWorkspace></main>
      </div>
    </div>
  )
}
