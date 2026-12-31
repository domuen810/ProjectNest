import ContactRegister from './ContactRegister'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import DirectoryRegister from './DirectoryRegister'

const permissions: string[] = []
vi.mock('../identity/IdentityContext', () => ({ useIdentity: () => ({ user: { permissions } }) }))
beforeEach(() => {
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false } },
  })
})
afterEach(() => {
  cleanup()
  permissions.length = 0
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
})

function open(kind: 'brand' | 'mall') {
  const row = { id: 'm1', name: 'Central', code: 'ODC', isActive: true, codeLocked: true,
    city: 'Wellington', address: '10 Main', siteAccess: 'North', createdAt: '2026-04-10', updatedAt: '2026-04-10' }
  const request = vi.fn(async (url: string, init: RequestInit) => {
    if (init.method === 'PUT') return new Response(null, { status: 204 })
    if (url.endsWith('/resources')) return Response.json({ files: [], stores: ['ODC165'], contacts: [] })
    return Response.json(url.endsWith('/m1') ? row : [row])
  })
  vi.stubGlobal('fetch', request)
  render(<MemoryRouter><DirectoryRegister kind={kind} /></MemoryRouter>)
  return request
}

it('keeps linked mall codes locked and sends the current code when editing the address', async () => {
  permissions.push('directory.manage')
  const request = open('mall')
  await screen.findByText('Linked Stores · ODC165')
  fireEvent.click(screen.getByText('Edit'))
  const address = await screen.findByLabelText('Address')
  expect(screen.queryByLabelText('Mall Code')).toBeNull()
  fireEvent.change(address, { target: { value: ' 20 Main ' } })
  fireEvent.click(screen.getByText('Save Changes'))
  await waitFor(() => expect(request).toHaveBeenCalledWith('/api/malls/m1', expect.objectContaining({
    method: 'PUT', body: JSON.stringify({ code: 'ODC', name: 'Central', city: 'Wellington', address: '20 Main', siteAccess: 'North' }),
  })))
  await screen.findByText('Linked Stores · ODC165')
})

it('allows a reader to inspect the brand and filter out its details', async () => {
  open('brand')
  await screen.findByText('Linked Stores · ODC165')
  expect(screen.queryByText('Edit')).toBeNull()
  expect(screen.queryByText('Create Brand')).toBeNull()
  fireEvent.change(screen.getByLabelText('Filter by Status'), { target: { value: 'Inactive' } })
  expect(screen.getByText('No matching brands.')).toBeTruthy()
  expect(screen.queryByText('Linked Stores · ODC165')).toBeNull()
})

it('saves contact edits with the directory token and keeps the owner read-only', async () => {
  permissions.push('directory.manage')
  const { default: ContactRegister } = await import('./ContactRegister')
  const contact = { id: 'c1', name: 'Alex', association: 'Central', brandId: null, isActive: true, phone: '123', position: 'Manager', email: 'old@example.com' }
  const request = vi.fn(async (url: string, options: RequestInit) => {
    if (url.endsWith('antiforgery')) return Response.json({ requestToken: 'test-token' })
    return Response.json(options.method === 'PUT' ? { ...contact, email: null } : [contact])
  })
  vi.stubGlobal('fetch', request)
  render(<MemoryRouter><ContactRegister /></MemoryRouter>)
  fireEvent.click(await screen.findByLabelText('Actions for Alex'))
  fireEvent.click(screen.getByText('Edit'))
  expect(screen.getByText('Mall · Central', { selector: 'dd' })).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: '' } })
  fireEvent.click(screen.getByText('Save Changes'))
  await waitFor(() => expect(screen.queryByText('Edit Contact')).toBeNull())
  expect(request).toHaveBeenCalledWith('/api/contacts/c1', expect.objectContaining({
    method: 'PUT', headers: expect.objectContaining({ RequestVerificationToken: 'test-token' }),
    body: JSON.stringify({ name: 'Alex', position: 'Manager', phone: '123', email: null }),
  }))
})

it('creates a mall contact with a verification token', async () => {
  permissions.push('directory.manage')
  const request = vi.fn(async (url: string) => {
    if (url.endsWith('/antiforgery')) return Response.json({ requestToken: 'token' })
    if (url.endsWith('/malls')) return Response.json([{ id: 'm', name: 'Central', code: 'CT' }])
    return Response.json([])
  })
  vi.stubGlobal('fetch', request)
  render(<MemoryRouter initialEntries={['/contacts/new']}><ContactRegister creating /></MemoryRouter>)
  await screen.findByText('Central · CT')
  fireEvent.change(screen.getByLabelText('Association'), { target: { value: 'mall:m' } })
  fireEvent.change(screen.getByLabelText('Full Name'), { target: { value: ' Taylor ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
  await waitFor(() => expect(request).toHaveBeenCalledWith('/api/contacts', expect.objectContaining({
    method: 'POST', headers: expect.objectContaining({ RequestVerificationToken: 'token' }),
    body: JSON.stringify({ name: 'Taylor', email: null, phone: null, position: null, mallId: 'm' }),
  })))
})
