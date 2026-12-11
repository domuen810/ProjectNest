import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import OrganizationPage from './OrganizationPage'

const mocks = vi.hoisted(() => ({
  createIdentityUser: vi.fn(),
  fetchIdentityUsers: vi.fn(),
  fetchJobPositions: vi.fn(),
  fetchSystemRoles: vi.fn(),
  updateIdentityUser: vi.fn(),
}))

vi.mock('../../lib/api', () => ({
  ...mocks,
  getErrorMessage: (error: unknown) => error instanceof Error ? error.message : 'Unexpected error',
}))

describe('OrganizationPage', () => {
  beforeEach(() => {
    mocks.fetchIdentityUsers.mockResolvedValue([])
    mocks.fetchJobPositions.mockResolvedValue([{ code: 'DESIGNER', name: 'Designer' }])
    mocks.fetchSystemRoles.mockResolvedValue([{ code: 'STAFF', name: 'Staff' }])
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('renders the focused user-creation page at the invite route', async () => {
    render(
      <MemoryRouter initialEntries={['/organization/new']}>
        <Routes>
          <Route path="/organization/new" element={<OrganizationPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Invite User', level: 1 })).toBeTruthy()
    expect(screen.getByLabelText('Initial password')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'User accounts' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Back to Administration' })).toBeTruthy()
  })
})
