import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import StoresPage from './StoresPage'

const permissions: string[] = []
vi.mock('../identity/IdentityContext', () => ({ useIdentity: () => ({ user: { permissions } }) }))

afterEach(() => {
  cleanup()
  permissions.length = 0
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function openStores() {
  const store = {
    id: 's1', brandId: 'b', brandName: 'Aster', mallId: 'm', mallName: 'Central',
    storeCode: 'AC01', shopNumber: '01', storeType: 0, status: 1,
  }
  const request = vi.fn(async (url: string, init: RequestInit) => {
    if (init.method === 'PUT') return new Response(null, { status: 204 })
    if (url.endsWith('/malls')) return Response.json([{ id: 'm', city: 'Auckland' }])
    if (url.endsWith('/projects/register')) return Response.json([{ id: 'p1', storeId: 's1', projectNumber: 'PN123' }])
    return Response.json([store])
  })
  vi.stubGlobal('fetch', request)
  render(<MemoryRouter><StoresPage /></MemoryRouter>)
  return request
}

it('links stores to React project details and restricts write actions to managers', async () => {
  openStores()
  const disclosure = await screen.findByRole('button', { name: 'AC01' })
  expect(screen.queryByRole('link', { name: 'PN123' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Actions for AC01' }))
  fireEvent.click(screen.getByRole('button', { name: 'View Details' }))
  expect(screen.getByRole('region', { name: 'Store Details — AC01' })).toBeTruthy()
  expect((await screen.findByRole('link', { name: 'PN123' })).getAttribute('href')).toBe('/projects/p1')
  fireEvent.click(disclosure)
  expect(screen.queryByRole('link', { name: 'PN123' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Actions for AC01' }))
  expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Create Store' })).toBeNull()
  const search = screen.getByLabelText('Search stores')
  fireEvent.change(search, { target: { value: 'other' } })
  expect(screen.getByText('No matching stores.')).toBeTruthy()
  fireEvent.change(search, { target: { value: 'pn123' } })
  expect(screen.getByText('AC01')).toBeTruthy()
})

it('submits a confirmed close and refreshes the store list', async () => {
  permissions.push('directory.manage')
  vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  const request = openStores()
  const actions = await screen.findByRole('button', { name: 'Actions for AC01' })
  fireEvent.click(actions)
  const close = screen.getByRole('button', { name: 'Close Store' })
  fireEvent.click(close)
  expect(request).toHaveBeenCalledTimes(3)
  fireEvent.click(actions)
  fireEvent.click(screen.getByRole('button', { name: 'Close Store' }))
  await waitFor(() => expect(request).toHaveBeenCalledTimes(7))
  expect(request).toHaveBeenCalledWith('/api/stores/s1/status', expect.objectContaining({
    method: 'PUT', body: JSON.stringify({ status: 2 }),
  }))
})


it('combines city search and the four store filters, including status zero', async () => {
  openStores()
  await screen.findByRole('option', { name: 'Central · Auckland' })
  fireEvent.change(screen.getByLabelText('Search stores'), { target: { value: 'auckland' } })
  for (const [label, value] of [['Brand', 'b'], ['Mall or City', 'm'], ['Linked Project', 'p1'], ['Store Status', '1']]) {
    fireEvent.change(screen.getByLabelText('Filter by ' + label), { target: { value } })
  }
  expect(screen.getByText('Showing 1 of 1')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Filter by Store Status'), { target: { value: '0' } })
  expect(screen.getByText('No matching stores.')).toBeTruthy()
})
