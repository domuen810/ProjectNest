/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { fireEvent, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

const read = (path: string) => readFileSync('test/fixtures/stitch/' + path, 'utf8')

function mount(screen: string, responses: Record<string, unknown>, listing = false) {
  const frame = document.createElement('iframe')
  document.body.appendChild(frame)
  const doc = frame.contentDocument!
  doc.body.innerHTML = new DOMParser().parseFromString(read('screens/' + screen + '.html'), 'text/html').body.innerHTML
  const proto = Object.getPrototypeOf(doc.createElement('dialog'))
  proto.showModal = function () { this.open = true }
  proto.close = function () { this.remove() }
  const assign = vi.fn()
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    if (init.method === 'POST') return Response.json({ id: 'new' })
    if (init.method === 'PUT') return Response.json(JSON.parse(String(init.body)))
    if (!(url in responses)) throw new Error(url)
    return Response.json(responses[url])
  })
  new Function('document', 'window', 'fetch', read('workspace-list.js') + read('directory.js') +
    read(listing ? 'contacts-register.js' : 'create-record.js'))(doc, { top: { location: { assign } }, addEventListener: vi.fn() }, fetch)
  return { doc, page: within(doc.body), assign, fetch }
}

afterEach(() => document.body.replaceChildren())

it('creates a login with the selected independent grants after validating the password confirmation', async () => {
  const { doc, page, assign, fetch } = mount('16b-invite-user', {
    '/api/identity/roles': [{ code: 'STAFF', name: 'Staff' }],
    '/api/identity/job-positions': [{ code: 'ENGINEER', name: 'Engineer' }],
    '/api/identity/milestone-permissions': [{ code: 'production.workshop.progress', name: 'Update progress' }],
  })
  await page.findByText('Staff')
  const form = doc.querySelector('form')!
  const input = (key: string, value: string) => fireEvent.input(form.elements.namedItem(key) as HTMLInputElement, { target: { value } })
  input('name', 'Taylor')
  input('email', 'taylor@example.test')
  input('jobPositionCode', 'ENGINEER')
  input('password', 'Test-only-Pass123!')
  fireEvent.click(page.getByLabelText('Staff'))
  fireEvent.click(page.getByLabelText('Update progress'))
  fireEvent.submit(form)
  expect(page.getByRole('alert').textContent).toContain('Passwords do not match')
  input('confirm', 'Test-only-Pass123!')
  fireEvent.submit(form)
  await waitFor(() => expect(assign).toHaveBeenCalledWith(expect.stringMatching(/\/organization$/)))
  expect(JSON.parse(String(fetch.mock.calls.at(-1)![1].body))).toMatchObject({
    jobPositionCode: 'ENGINEER', systemRoleCodes: ['STAFF'], milestonePermissionCodes: ['production.workshop.progress'],
  })
})

it('creates a contact for one selected owner using the directory request token', async () => {
  const { doc, page, assign, fetch } = mount('15b-create-contact', {
    '/api/project-reference/brands': [], '/api/project-reference/malls': [{ id: 'm', name: 'Central', code: 'CT' }],
    '/api/directory/antiforgery': { requestToken: 'token' },
  })
  await page.findByText('Central · CT')
  fireEvent.change(page.getByRole('combobox'), { target: { value: 'mall:m' } })
  fireEvent.input(page.getByLabelText(/Full Name/), { target: { value: 'Taylor' } })
  fireEvent.submit(doc.querySelector('form')!)
  await waitFor(() => expect(assign).toHaveBeenCalledWith(expect.stringMatching(/\/contacts$/)))
  expect(fetch).toHaveBeenCalledWith('/api/contacts', expect.objectContaining({
    method: 'POST', headers: expect.objectContaining({ RequestVerificationToken: 'token' }),
    body: JSON.stringify({ name: 'Taylor', email: null, phone: null, position: null, mallId: 'm' }),
  }))
})

it.each([true, false])('limits contact actions to the signed-in permissions, canManage=%s', async canManage => {
  const { doc, page } = mount('15-contacts-register', {
    '/api/identity/me': { permissions: canManage ? ['directory.manage'] : [] },
    '/api/contacts': [{ id: 'one', name: 'Taylor', association: 'Central', mallId: 'm', isActive: true }],
    '/api/directory/antiforgery': { requestToken: 'token' },
  }, true)
  fireEvent.click(await page.findByRole('button', { name: 'Actions for Taylor' }))
  expect(doc.getElementById('add-contact')!.hidden).toBe(!canManage)
  expect(page.queryAllByRole('menuitem')).toHaveLength(canManage ? 3 : 1)
  if (!canManage) return
  fireEvent.click(page.getByRole('menuitem', { name: 'Deactivate' }))
  fireEvent.submit(doc.querySelector('dialog form')!)
  await waitFor(() => expect(doc.querySelector('tbody')!.textContent).toContain('Inactive'))
})

it('saves edited contact details by ID and updates the register', async () => {
  const contactId = '053034d6-2f2e-4469-9bf0-ba3cb18c077f'
  const { doc, page, fetch } = mount('15-contacts-register', {
    '/api/identity/me': { permissions: ['directory.manage'] },
    '/api/contacts': [{ id: contactId, name: 'Taylor', association: 'Central', mallId: 'm', isActive: true }],
    '/api/directory/antiforgery': { requestToken: 'token' },
  }, true)

  fireEvent.click(await page.findByRole('button', { name: 'Actions for Taylor' }))
  fireEvent.click(page.getByRole('menuitem', { name: 'Edit' }))
  const dialog = within(page.getByRole('dialog'))
  fireEvent.input(dialog.getByLabelText('Full Name'), { target: { value: 'Taylor Lee' } })
  fireEvent.submit(doc.querySelector('dialog form')!)

  await page.findByRole('button', { name: 'Taylor Lee' })
  expect(fetch).toHaveBeenCalledWith('/api/contacts/' + contactId, expect.objectContaining({
    method: 'PUT',
    headers: expect.objectContaining({ RequestVerificationToken: 'token' }),
    body: JSON.stringify({ name: 'Taylor Lee', position: '', phone: '', email: null }),
  }))
  expect(page.getByText('Mall · Central')).toBeTruthy()
})
