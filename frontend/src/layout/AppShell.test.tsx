import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import AppShell from './AppShell'

const mocks = vi.hoisted(() => ({
  permissions: [] as string[],
  fetchProjects: vi.fn(),
  fetchStores: vi.fn(),
  fetchSurveyWorkspace: vi.fn(),
  fetchIdentityUsers: vi.fn(),
}))

vi.mock('../lib/api', () => ({
  ...mocks,
  RECORD_COUNTS_CHANGED_EVENT: 'projectnest:record-counts-changed',
  getErrorMessage: (error: unknown) => error instanceof Error ? error.message : 'Unexpected error',
}))

vi.mock('../features/identity/IdentityContext', () => ({
  useIdentity: () => ({
    user: { id: 'user-1', name: 'Test user', permissions: mocks.permissions },
    signOut: vi.fn(),
  }),
}))

beforeEach(() => {
  mocks.fetchProjects.mockResolvedValue([{}, {}])
  mocks.fetchStores.mockResolvedValue([{}])
  mocks.fetchSurveyWorkspace.mockResolvedValue({ workOrders: [{}, {}, {}] })
  mocks.fetchIdentityUsers.mockResolvedValue([{}, {}, {}, {}])
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  mocks.permissions = []
})

describe('AppShell navigation', () => {
  it('shows icon navigation without group headings and keeps restricted links hidden', () => {
    render(<MemoryRouter><AppShell /></MemoryRouter>)

    const navigation = screen.getByRole('navigation', { name: 'Main navigation' })
    const links = within(navigation).getAllByRole('link')
    expect(links).toHaveLength(9)
    expect(links.every((link) => link.querySelector('svg[aria-hidden="true"]'))).toBe(true)
    expect(within(navigation).queryByText('Work management')).toBeNull()
    expect(within(navigation).queryByText('Future scope')).toBeNull()
    expect(within(navigation).queryByRole('link', { name: /Users & access/ })).toBeNull()
    expect(within(navigation).getByRole('link', { name: /Later phases/ }).getAttribute('href')).toBe('/future')
  })

  it('retains the permission-controlled link and closes the mobile menu on navigation', () => {
    mocks.permissions = ['identity.users.manage']
    render(<MemoryRouter><AppShell /></MemoryRouter>)

    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))
    expect(screen.getByRole('button', { name: 'Close navigation' })).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: /Users & access/ }))
    expect(screen.queryByRole('button', { name: 'Close navigation' })).toBeNull()
  })

  it('shows accessible record counts and retains preview labels', async () => {
    mocks.permissions = ['identity.users.manage']
    render(<MemoryRouter><AppShell /></MemoryRouter>)
    const navigation = screen.getByRole('navigation', { name: 'Main navigation' })
    await waitFor(() => {
      expect(within(navigation).getByRole('link', { name: /Projects/ }).textContent).toContain('2')
      expect(within(navigation).getByRole('link', { name: /Stores/ }).textContent).toContain('1')
      expect(within(navigation).getByRole('link', { name: /Site surveys/ }).textContent).toContain('3')
      expect(within(navigation).getByRole('link', { name: /Users & access/ }).textContent).toContain('4')
    })
    expect(within(navigation).getByRole('link', { name: /Drawings/ }).textContent).toContain('Preview')
    expect(within(navigation).getByRole('link', { name: /Later phases/ }).textContent).toContain('Future')
  })

  it('refreshes counts after a change and shows errors instead of zero', async () => {
    mocks.fetchStores.mockRejectedValue(new Error('Unavailable'))
    render(<MemoryRouter><AppShell /></MemoryRouter>)
    await screen.findByLabelText('Stores count unavailable: Unavailable')
    expect(mocks.fetchIdentityUsers).not.toHaveBeenCalled()
    mocks.fetchProjects.mockResolvedValue([{}, {}, {}])
    window.dispatchEvent(new Event('projectnest:record-counts-changed'))
    await waitFor(() => expect(
      within(screen.getByRole('navigation', { name: 'Main navigation' }))
        .getByRole('link', { name: /Projects/ }).textContent,
    ).toContain('3'))
  })
})
