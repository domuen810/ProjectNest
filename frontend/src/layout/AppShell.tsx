import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useIdentity } from '../features/identity/IdentityContext'

const navigation = [
  {
    label: 'Workspace',
    links: [
      { to: '/', label: 'Overview', mark: 'O', status: '' },
    ],
  },
  {
    label: 'Work management',
    links: [
      { to: '/projects', label: 'Projects', mark: 'P', status: 'Live' },
      { to: '/stores', label: 'Stores', mark: 'S', status: 'Live' },
      { to: '/directory', label: 'Brands & Malls', mark: 'B', status: 'Preview' },
      { to: '/contacts', label: 'Contacts', mark: 'C', status: 'Preview' },
    ],
  },
  {
    label: 'Project workflow',
    links: [
      { to: '/surveys', label: 'Site surveys', mark: 'V', status: 'Preview' },
      { to: '/drawings', label: 'Drawings', mark: 'D', status: 'Preview' },
      { to: '/production', label: 'Production', mark: 'F', status: 'Preview' },
    ],
  },
  {
    label: 'Administration',
    links: [
      { to: '/organization', label: 'Users & access', mark: 'U', status: 'Live' },
    ],
  },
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
  const pageName =
    location.pathname.startsWith('/projects/') && location.pathname !== '/projects/new'
      ? 'Project record'
      : pageNames[location.pathname] ?? 'ProjectNest'
  const visibleNavigation = navigation
    .map((group) => ({
      ...group,
      links: group.links.filter((item) =>
        item.to !== '/organization' || user?.permissions.includes('identity.users.manage')),
    }))
    .filter((group) => group.links.length > 0)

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
          {visibleNavigation.map((group) => (
            <div className="nav-group" key={group.label}>
              <p className="nav-group-label">{group.label}</p>
              {group.links.map((item) => (
                <NavLink
                  className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
                  end={item.to === '/'}
                  key={item.to}
                  onClick={() => setIsMenuOpen(false)}
                  to={item.to}
                >
                  <span className="nav-mark" aria-hidden="true">{item.mark}</span>
                  <span className="nav-link-text">{item.label}</span>
                  {item.status && <span className={`nav-status ${item.status === 'Live' ? 'nav-status-live' : ''}`}>{item.status}</span>}
                </NavLink>
              ))}
            </div>
          ))}
          <div className="nav-group nav-future-group">
            <p className="nav-group-label">Future scope</p>
            <NavLink
              className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
              onClick={() => setIsMenuOpen(false)}
              to="/future"
            >
              <span className="nav-mark" aria-hidden="true">+</span>
              <span className="nav-link-text">Later phases</span>
              <span className="nav-status nav-status-future">Future</span>
            </NavLink>
          </div>
        </nav>

        <div className="sidebar-footer">
          <div className="api-indicator"><span className="api-indicator-dot" /><span><strong>Connected modules</strong><small>Identity · Projects · Stores</small></span></div>
          <p>Other MVP workflows are presented as previews until their APIs are available.</p>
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
