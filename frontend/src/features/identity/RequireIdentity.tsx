import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useIdentity } from './IdentityContext'

export function RequireIdentity() {
  const { user, isLoading, error, reload } = useIdentity()
  const location = useLocation()

  if (isLoading) {
    return <div className="state-block">Checking your session…</div>
  }

  if (error) {
    return (
      <div className="page-stack">
        <div className="state-block state-error">
          <strong>Unable to check your session</strong>
          <p>{error}</p>
          <button className="button button-secondary button-small" type="button" onClick={() => void reload()}>
            Retry
          </button>
        </div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return <Outlet />
}

export function RequireAdministrator() {
  const { user } = useIdentity()
  if (!user?.permissions.includes('identity.users.manage')) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}

export function RequireProjectManager() {
  const { user } = useIdentity()
  if (!user?.permissions.includes('projects.manage')) {
    return <Navigate to="/projects" replace />
  }

  return <Outlet />
}

export function RequireDirectoryManager() {
  const { user } = useIdentity()
  const { pathname } = useLocation()
  if (!user?.permissions.includes('directory.manage')) {
    return <Navigate to={pathname.startsWith('/contacts') ? '/contacts' : pathname.startsWith('/brands') ? '/brands' : '/malls'} replace />
  }
  return <Outlet />
}
