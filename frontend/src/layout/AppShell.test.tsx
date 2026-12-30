import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import AppShell from './AppShell'

const mocks = vi.hoisted(() => ({
  permissions: [] as string[],
  fetchProjects: vi.fn(),
  fetchStores: vi.fn(),
  fetchSurveyWorkspace: vi.fn(),
  fetchIdentityUsers: vi.fn(),
  fetchDrawingRevisions: vi.fn(),
  fetchProductionOrders: vi.fn(),
}))

vi.mock('../lib/api', () => ({
  ...mocks,
  RECORD_COUNTS_CHANGED_EVENT: 'projectnest:record-counts-changed',
  getErrorMessage: (error: unknown) => error instanceof Error ? error.message : 'Unexpected error',
}))

vi.mock('../features/identity/IdentityContext', () => ({
  useIdentity: () => ({
    user: { id: 'user-1', name: 'Test user', permissions: mocks.permissions, systemRoleCodes: ['ADMIN'] },
    signOut: vi.fn(),
  }),
}))

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({
    matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }))
  mocks.fetchProjects.mockResolvedValue([{}, {}])
  mocks.fetchStores.mockResolvedValue([{}])
  mocks.fetchSurveyWorkspace.mockResolvedValue({ workOrders: [{}, {}, {}] })
  mocks.fetchIdentityUsers.mockResolvedValue([{}, {}, {}, {}])
  mocks.fetchDrawingRevisions.mockResolvedValue([])
  mocks.fetchProductionOrders.mockResolvedValue([])
})

afterEach(() => {
  cleanup()
  window.localStorage.removeItem('projectnest:sidebar-collapsed')
  vi.unstubAllGlobals()
  vi.resetAllMocks()
  mocks.permissions = []
})

describe('AppShell navigation', () => {
  it('places the signed-in account in the sidebar and gives the desktop page a single heading area', () => {
    const { container } = render(<MemoryRouter initialEntries={['/directory']}><AppShell /></MemoryRouter>)

    expect(within(screen.getByRole('complementary')).getByLabelText('Account menu for Test user')).toBeTruthy()
    expect(screen.queryByText('Admin User')).toBeNull()
    expect(container.querySelector('.projectnest-wordmark')?.textContent).toBe('ProjectNest')
    expect(screen.queryByText('Project Workspace')).toBeNull()
    expect(screen.getByRole('main', { name: 'Brands & Malls' })).toBeTruthy()
    expect(container.querySelector('.topbar')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Notifications' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Help' })).toBeNull()
  })

  it('places Administration directly above the account footer for an admin', async () => {
    mocks.permissions = ['identity.users.manage']
    render(<MemoryRouter initialEntries={['/organization']}><AppShell /></MemoryRouter>)

    const sidebar = within(screen.getByRole('complementary'))
    const nav = sidebar.getByRole('navigation', { name: 'Main navigation' })
    const administration = within(nav).getByRole('link', { name: /Administration/ })
    const account = sidebar.getByLabelText('Account menu for Test user')
    expect(within(nav).getAllByRole('link').at(-1)).toBe(administration)
    expect(account.closest('.sidebar-account-footer')?.previousElementSibling).toBe(nav)
    expect(administration.getAttribute('aria-current')).toBe('page')
    expect(sidebar.queryByText('ADMIN')).toBeNull()
    expect(sidebar.queryByText('Test user')).toBeNull()
    await waitFor(() => expect(administration.textContent).toContain('4 records'))
  })

  it('keeps the entry module selected across project tabs and restores it on back', () => {
    let go!: ReturnType<typeof useNavigate>
    function Shell() {
      go = useNavigate()
      return <AppShell />
    }
    render(<MemoryRouter initialEntries={['/surveys']}><Shell /></MemoryRouter>)
    const sidebar = within(screen.getByRole('navigation', { name: 'Main navigation' }))
    for (const path of ['/surveys/work-orders/preview?workOrderId=w1', '/projects/p1', '/drawings?projectId=p1', '/production?projectId=p1']) {
      act(() => { void go(path) })
      expect(sidebar.getByRole('link', { current: 'page' }).getAttribute('href')).toBe('/surveys')
    }
    fireEvent.click(sidebar.getByRole('link', { name: /Drawings/ }))
    expect(sidebar.getByRole('link', { current: 'page' }).getAttribute('href')).toBe('/drawings')
    act(() => { void go(-1) })
    expect(sidebar.getByRole('link', { current: 'page' }).getAttribute('href')).toBe('/surveys')
  })

  it.each([
    '/',
    '/projects',
    '/projects/project-1',
    '/projects/new',
    '/stores',
    '/brands',
    '/brands/new',
    '/malls',
    '/contacts',
    '/surveys/work-orders/work-order-1',
    '/drawings',
    '/drawings/new',
    '/production',
    '/production/new',
    '/production/order-1',
    '/organization',
  ])('shows the same main navigation on %s', async (path) => {
    render(<MemoryRouter initialEntries={[path]}><AppShell /></MemoryRouter>)

    expect(screen.getAllByRole('navigation', { name: 'Main navigation' })).toHaveLength(1)
    await waitFor(() => expect(within(screen.getByRole('navigation', { name: 'Main navigation' })).getByRole('link', { name: /Projects/ }).textContent).toContain('2 records'))
  })

  it('keeps the current reference data section selected on its creation page', async () => {
    render(<MemoryRouter initialEntries={['/brands/new']}><AppShell /></MemoryRouter>)
    const navigation = screen.getByRole('navigation', { name: 'Main navigation' })
    const directory = within(navigation).getByRole('group', { name: 'Reference data' })
    expect(within(directory).getByRole('link', { name: 'Brands' }).getAttribute('aria-current')).toBe('page')
    expect(within(directory).getByRole('link', { name: 'Malls' }).getAttribute('href')).toBe('/malls')
    expect(within(directory).getByRole('link', { name: 'Saved Contacts' }).getAttribute('href')).toBe('/contacts')
    await waitFor(() => expect(screen.getByRole('link', { name: /Projects/ }).textContent).toContain('2 records'))
  })

  it('opens sidebar pages with the arrow keys and preserves focus for further navigation', async () => {
    mocks.permissions = ['identity.users.manage']
    render(<MemoryRouter initialEntries={['/brands']}><AppShell /></MemoryRouter>)

    const sidebar = screen.getByRole('complementary')
    const nav = within(screen.getByRole('navigation', { name: 'Main navigation' }))
    const overview = nav.getByRole('link', { name: 'Overview' })
    const brands = nav.getByRole('link', { name: 'Brands' })
    const malls = nav.getByRole('link', { name: 'Malls' })
    const contacts = nav.getByRole('link', { name: 'Saved Contacts' })
    const admin = nav.getByRole('link', { name: /Administration/ })

    brands.focus()
    fireEvent.keyDown(brands, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(malls)
    expect(screen.getByRole('main', { name: 'Reference Data / Malls' })).toBeTruthy()
    fireEvent.keyDown(malls, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(contacts)
    expect(screen.getByRole('main', { name: 'Reference Data / Saved Contacts' })).toBeTruthy()
    fireEvent.keyDown(contacts, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(malls)
    expect(malls.getAttribute('aria-current')).toBe('page')
    fireEvent.keyDown(malls, { key: 'ArrowDown' })
    fireEvent.keyDown(contacts, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(admin)
    expect(screen.getByRole('main', { name: 'Users & access' })).toBeTruthy()
    fireEvent.keyDown(admin, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(admin)

    sidebar.focus()
    fireEvent.keyDown(sidebar, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(overview)
    expect(screen.getByRole('main', { name: 'Company Portfolio Overview' })).toBeTruthy()
    await waitFor(() => expect(admin.textContent).toContain('4 records'))
  })

  it('toggles from blank space, preserves navigation links and remembers the compact state', async () => {
    const views = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppShell /></MemoryRouter>)
    const first = views('/brands')

    const sidebar = screen.getByRole('complementary')
    expect(sidebar.getAttribute('aria-label')).toContain('expanded')
    expect(within(sidebar).queryByRole('button', { name: 'Collapse sidebar' })).toBeNull()
    fireEvent.click(within(sidebar).getByRole('navigation', { name: 'Main navigation' }))
    expect(first.container.querySelector('.app-shell')?.classList.contains('sidebar-collapsed')).toBe(true)
    expect(sidebar.getAttribute('aria-label')).toContain('collapsed')
    const mark = sidebar.querySelector('.projectnest-mark')!
    expect(mark).toBeTruthy()
    fireEvent.click(mark)
    expect(sidebar.getAttribute('aria-label')).toContain('collapsed')
    expect(sidebar.querySelector('.projectnest-wordmark')?.textContent).toBe('ProjectNest')
    expect(sidebar.querySelector('.projectnest-accent-j')?.textContent).toBe('j')
    const brands = within(sidebar).getByRole('link', { name: 'Brands' })
    expect(brands.querySelector('svg')).toBeTruthy()
    expect(brands.getAttribute('title')).toBe('Brands')
    fireEvent.click(brands)
    expect(sidebar.getAttribute('aria-label')).toContain('collapsed')
    await waitFor(() => expect(within(sidebar).getByText('2 records')).toBeTruthy())
    first.unmount()

    const next = views('/production')
    const restoredSidebar = screen.getByRole('complementary')
    expect(restoredSidebar.getAttribute('aria-label')).toContain('collapsed')
    fireEvent.keyDown(restoredSidebar, { key: ' ' })
    expect(next.container.querySelector('.app-shell')?.classList.contains('sidebar-collapsed')).toBe(false)
    expect(restoredSidebar.getAttribute('aria-label')).toContain('expanded')
    await waitFor(() => expect(screen.getByRole('link', { name: /Projects/ }).textContent).toContain('2 records'))
  })

  it('shows icon navigation without group headings and keeps restricted links hidden', () => {
    render(<MemoryRouter initialEntries={['/future']}><AppShell /></MemoryRouter>)

    const navigation = screen.getByRole('navigation', { name: 'Main navigation' })
    const links = within(navigation).getAllByRole('link')
    expect(links).toHaveLength(6)
    expect(links.every((link) => link.querySelector('svg[aria-hidden="true"]'))).toBe(true)
    expect(within(navigation).queryByText('Work management')).toBeNull()
    expect(within(navigation).queryByText('Future scope')).toBeNull()
    expect(within(navigation).queryByRole('link', { name: /Administration/ })).toBeNull()
  })

  it('retains the permission-controlled link and closes the mobile menu on navigation', () => {
    mocks.permissions = ['identity.users.manage']
    vi.mocked(window.matchMedia).mockReturnValue({
      matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    } as unknown as MediaQueryList)
    render(<MemoryRouter initialEntries={['/future']}><AppShell /></MemoryRouter>)

    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))
    fireEvent.click(screen.getByRole('complementary'))
    expect(window.localStorage.getItem('projectnest:sidebar-collapsed')).toBeNull()
    expect(screen.getByRole('button', { name: 'Close navigation' })).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: /Administration/ }))
    expect(screen.queryByRole('button', { name: 'Close navigation' })).toBeNull()
  })

  it('shows accessible record counts and live operational registers', async () => {
    mocks.permissions = ['identity.users.manage']
    render(<MemoryRouter initialEntries={['/future']}><AppShell /></MemoryRouter>)
    const navigation = screen.getByRole('navigation', { name: 'Main navigation' })
    await waitFor(() => {
      expect(within(navigation).getByRole('link', { name: /Projects/ }).textContent).toContain('2')
      expect(within(navigation).getByRole('link', { name: /Reference Data/ }).textContent).toContain('1')
      expect(within(navigation).getByRole('link', { name: /Site surveys/ }).textContent).toContain('3')
      expect(within(navigation).getByRole('link', { name: /Administration/ }).textContent).toContain('4')
    })
    expect(within(navigation).getByRole('link', { name: /Drawings/ }).textContent).toContain('0')
    expect(within(navigation).getByRole('link', { name: /Production/ }).textContent).toContain('0')
  })

  it('refreshes counts after a change and shows errors instead of zero', async () => {
    mocks.fetchStores.mockRejectedValue(new Error('Unavailable'))
    render(<MemoryRouter initialEntries={['/future']}><AppShell /></MemoryRouter>)
    await screen.findByLabelText('Reference Data count unavailable: Unavailable')
    expect(mocks.fetchIdentityUsers).not.toHaveBeenCalled()
    mocks.fetchProjects.mockResolvedValue([{}, {}, {}])
    window.dispatchEvent(new Event('projectnest:record-counts-changed'))
    await waitFor(() => expect(
      within(screen.getByRole('navigation', { name: 'Main navigation' }))
        .getByRole('link', { name: /Projects/ }).textContent,
    ).toContain('3'))
  })
})
