import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useIdentity } from './IdentityContext'

type LoginLocationState = {
  from?: {
    pathname?: string
  }
}

export default function LoginPage() {
  const { user, isLoading, signIn } = useIdentity()
  const location = useLocation()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isPasswordVisible, setIsPasswordVisible] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (isLoading) {
    return <div className="state-block">Checking your session…</div>
  }
  if (user) {
    return <Navigate to="/" replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      await signIn(email, password)
      const state = location.state as LoginLocationState | null
      navigate(state?.from?.pathname ?? '/', { replace: true })
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Unable to sign in.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="identity-login">
      <div className="identity-login-content">
        <div className="identity-login-brand" aria-label="ProjectNest">
          <span className="identity-login-mark" aria-hidden="true"><i /><i /><i /><i /></span>
          <strong>ProjectNest</strong>
        </div>
        <section className="form-card identity-login-card">
          <div className="panel-heading">
            <div>
              <h1>Sign in</h1>
              <p>Enter your credentials to access your workspace.</p>
            </div>
          </div>
          <form className="identity-form" onSubmit={handleSubmit}>
            <label className="field">
              <span>Email</span>
              <input
                autoComplete="email"
                placeholder="name@workspace.com"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Password</span>
              <span className="identity-password-field">
                <input
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  type={isPasswordVisible ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <button
                  aria-pressed={isPasswordVisible}
                  className="identity-password-toggle"
                  onClick={() => setIsPasswordVisible((visible) => !visible)}
                  type="button"
                >
                  {isPasswordVisible ? 'Hide password' : 'Show password'}
                </button>
              </span>
            </label>
            {error && <p className="inline-error" role="alert">{error}</p>}
            <div className="form-actions">
              <button className="button button-primary" disabled={isSubmitting} type="submit">
                {isSubmitting ? 'Signing in…' : 'Sign in'}
              </button>
            </div>
          </form>
        </section>
        <aside className="validation-annotation" aria-label="Validation state annotation">
          <span className="annotation-dot" aria-hidden="true" />
          <p className="annotation-text">
            <span className="annotation-label">Validation state annotation:</span>
            {' '}Generic inline error message renders beneath the affected field or above the submit action when credentials are invalid or required fields are empty.
          </p>
        </aside>
      </div>
    </main>
  )
}
