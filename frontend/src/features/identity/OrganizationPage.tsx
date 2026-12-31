import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  createIdentityUser,
  fetchIdentityUsers,
  fetchJobPositions,
  fetchMilestonePermissions,
  fetchSystemRoles,
  getErrorMessage,
  updateIdentityUser,
} from '../../lib/api'
import type { IdentityUser, JobPosition, SystemRole } from '../../types'

type UserForm = {
  name: string
  email: string
  confirmPassword: string
  milestonePermissionCodes: string[]
  password: string
  jobPositionCode: string
  systemRoleCodes: string[]
  isActive: boolean
}

const emptyForm: UserForm = {
  name: '',
  email: '',
  confirmPassword: '',
  milestonePermissionCodes: [],
  password: '',
  jobPositionCode: '',
  systemRoleCodes: [],
  isActive: true,
}

export default function OrganizationPage() {
  const isInvitePage = useLocation().pathname === '/organization/new'
  const [users, setUsers] = useState<IdentityUser[]>([])
  const [grants, setGrants] = useState<{ code: string; name: string }[]>([])
  const [roles, setRoles] = useState<SystemRole[]>([])
  const [positions, setPositions] = useState<JobPosition[]>([])
  const [form, setForm] = useState<UserForm>(emptyForm)
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  async function loadData(signal?: AbortSignal) {
    setIsLoading(true)
    setError(null)
    try {
      const [loadedUsers, loadedRoles, loadedPositions, loadedGrants] = await Promise.all([
        fetchIdentityUsers(signal),
        fetchSystemRoles(signal),
        fetchJobPositions(signal),
        fetchMilestonePermissions(signal),
      ])
      setUsers(loadedUsers)
      setRoles(loadedRoles)
      setGrants(loadedGrants)
      setPositions(loadedPositions)
      setForm((current) => ({
        ...current,
        jobPositionCode: current.jobPositionCode || loadedPositions[0]?.code || '',
      }))
    } catch (loadError) {
      if (!signal?.aborted) {
        setError(getErrorMessage(loadError))
      }
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false)
      }
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    void loadData(controller.signal)
    return () => controller.abort()
  }, [])

  function selectUser(user: IdentityUser) {
    setSelectedUserId(user.id)
    setForm({
      name: user.name,
      email: user.email,
      password: '',
      jobPositionCode: user.jobPositionCode,
      confirmPassword: '',
      milestonePermissionCodes: [...user.milestonePermissionCodes],
      systemRoleCodes: [...user.systemRoleCodes],
      isActive: user.isActive,
    })
    setError(null)
    setSuccess(null)
  }

  function toggleRole(roleCode: string) {
    setForm((current) => ({
      ...current,
      systemRoleCodes: current.systemRoleCodes.includes(roleCode)
        ? current.systemRoleCodes.filter((code) => code !== roleCode)
        : [...current.systemRoleCodes, roleCode],
    }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.systemRoleCodes.length) {
      setError('Select at least one system role.')
      return
    }
    if (!selectedUserId && form.password !== form.confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setIsSubmitting(true)
    setError(null)
    setSuccess(null)
    try {
      if (selectedUserId) {
        const updatedUser = await updateIdentityUser(selectedUserId, {
          name: form.name,
          email: form.email,
          jobPositionCode: form.jobPositionCode,
          isActive: form.isActive,
          systemRoleCodes: form.systemRoleCodes,
          milestonePermissionCodes: form.milestonePermissionCodes,
        })
        setUsers((current) => current.map((user) => user.id === updatedUser.id ? updatedUser : user))
        setSuccess('User account updated.')
      } else {
        const createdUser = await createIdentityUser({
          name: form.name,
          email: form.email,
          password: form.password,
          jobPositionCode: form.jobPositionCode,
          systemRoleCodes: form.systemRoleCodes,
          milestonePermissionCodes: form.milestonePermissionCodes,
        })
        setUsers((current) => [...current, createdUser].sort((a, b) => a.name.localeCompare(b.name)))
        setSuccess('User created.')
        setSelectedUserId(createdUser.id)
        setForm({
          name: createdUser.name,
          email: createdUser.email,
          password: '',
          jobPositionCode: createdUser.jobPositionCode,
          confirmPassword: '',
          milestonePermissionCodes: createdUser.milestonePermissionCodes,
          systemRoleCodes: createdUser.systemRoleCodes,
          isActive: createdUser.isActive,
        })
      }
    } catch (submitError) {
      setError(getErrorMessage(submitError))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Administration</p>
          <h1>{isInvitePage ? 'Invite User' : 'Users & access'}</h1>
        </div>
        {isInvitePage ? (
          <Link className="button button-secondary" to="/organization">Back to Administration</Link>
        ) : (
          <Link className="button button-primary" to="/organization/new">Create user</Link>
        )}
      </div>

      {error && <div className="state-block state-error" role="alert">{error}</div>}
      {success && <div className="state-block" role="status">{success}</div>}

      <div className={`split-panels identity-panels${isInvitePage ? ' identity-invite-panels' : ''}`}>
        {!isInvitePage && <section className="panel">
          <div className="panel-toolbar">
            <div>
              <h2>User accounts</h2>
              <p>{users.length} user{users.length === 1 ? '' : 's'}</p>
            </div>
          </div>
          {isLoading ? (
            <div className="state-block">Loading users…</div>
          ) : users.length === 0 ? (
            <div className="empty-state compact-empty">
              <span className="empty-state-mark" aria-hidden="true">U</span>
              <h3>No users found</h3>
              <p>Create a user to grant access to ProjectNest.</p>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="data-table data-table--users">
                <thead>
                  <tr><th>User</th><th>Job position</th><th>Roles</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id} className={selectedUserId === user.id ? 'identity-row-selected' : ''}>
                      <td>
                        <button
                          className="identity-user-select"
                          disabled={!user.hasLoginAccount}
                          type="button"
                          onClick={() => selectUser(user)}
                        >
                          <strong>{user.name}</strong>
                          <span>{user.email}</span>
                        </button>
                      </td>
                      <td>{user.jobPositionName}</td>
                      <td>{user.systemRoleCodes.length ? user.systemRoleCodes.join(', ') : '—'}</td>
                      <td>{!user.hasLoginAccount ? 'No login' : user.isActive ? 'Active' : 'Inactive'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>}

        <section className="form-card identity-editor">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">
                {selectedUserId ? 'Edit account access' : 'New account'}
              </p>
              <h2>{selectedUserId ? form.name : isInvitePage ? 'Invite User' : 'Create user'}</h2>
            </div>
          </div>
          <form className="identity-form" onSubmit={handleSubmit}>
            <label className="field">
              <span>Name</span>
              <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
            </label>
            <label className="field">
              <span>Email</span>
              <input
                autoComplete="email"
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                required
              />
            </label>
            {!selectedUserId && (
              <>
                <label className="field">
                  <span>Initial password</span>
                  <input
                    autoComplete="new-password"
                    type="password"
                    value={form.password}
                    onChange={(event) => setForm({ ...form, password: event.target.value })}
                    required
                  />
                </label>
                <label className="field">
                  <span>Confirm password</span>
                  <input type="password" autoComplete="new-password" required value={form.confirmPassword}
                    onChange={event => setForm({ ...form, confirmPassword: event.target.value })} />
                </label>
              </>
            )}

            <label className="field">
              <span>Job position</span>
              <select
                value={form.jobPositionCode}
                onChange={(event) => setForm({ ...form, jobPositionCode: event.target.value })}
                required
              >
                {positions.map((position) => (
                  <option key={position.code} value={position.code}>{position.name}</option>
                ))}
              </select>
            </label>

            <fieldset className="identity-role-list">
              <legend>System roles</legend>
              {roles.map((role) => (
                <label key={role.code} className="identity-role-option">
                  <input
                    type="checkbox"
                    checked={form.systemRoleCodes.includes(role.code)}
                    onChange={() => toggleRole(role.code)}
                  />
                  <span><strong>{role.name}</strong><small>{role.code}</small></span>
                </label>
              ))}
            </fieldset>

            <fieldset className="identity-role-list">
              <legend>Milestone permissions</legend>
              {grants.map(grant => <label key={grant.code} className="identity-role-option">
                <input type="checkbox" checked={form.milestonePermissionCodes.includes(grant.code)}
                  onChange={event => {
                    const checked = event.target.checked
                    setForm(previous => ({
                      ...previous,
                      milestonePermissionCodes: checked ? [...previous.milestonePermissionCodes, grant.code]
                        : previous.milestonePermissionCodes.filter(code => code !== grant.code),
                    }))
                  }} />
                <span><strong>{grant.name}</strong><small>{grant.code}</small></span>
              </label>)}
            </fieldset>
            {selectedUserId && (
              <label className="identity-active-option">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
                />
                <span>Account active</span>
              </label>
            )}

            <div className="form-actions">
              <button className="button button-primary" disabled={isSubmitting || isLoading} type="submit">
                {isSubmitting ? 'Saving…' : selectedUserId ? 'Save access' : 'Create user'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  )
}
