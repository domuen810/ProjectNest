/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { fireEvent, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const html = readFileSync('test/fixtures/stitch/screens/16-administration.html', 'utf8')

function setup() {
  const frame = document.createElement('iframe')
  document.body.appendChild(frame)
  const frameDocument = frame.contentDocument!
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  frameDocument.body.innerHTML = parsed.body.innerHTML
  const script = Array.from(parsed.querySelectorAll('script'))
    .find((element) => element.textContent?.includes('const { pageSize }'))?.textContent
  if (!script) throw new Error('Administration script not found')
  const users = Array.from({ length: 26 }, (_, index) => ({
    id: `user-${index + 1}`,
    name: `User ${String(index + 1).padStart(2, '0')}`,
    email: `user${index + 1}@example.test`,
    jobPositionCode: 'DESIGNER',
    jobPositionName: 'Designer',
    isActive: true,
    hasLoginAccount: true,
    lastActiveAt: null,
    systemRoleCodes: ['STAFF'],
    milestonePermissionCodes: [],
  }))
  const fetch = vi.fn(async (path: string, options?: { method?: string; body?: string }) => {
    let data: unknown
    if (path === '/api/identity/users') data = users
    else if (path === '/api/identity/roles') data = [{ code: 'STAFF', name: 'Staff' }]
    else if (path === '/api/identity/job-positions') data = [{ code: 'DESIGNER', name: 'Designer' }]
    else if (path === '/api/identity/milestone-permissions') data = []
    else if (path === '/api/identity/users/user-1/deactivate' && options?.method === 'POST') {
      data = { ...users[0], isActive: false }
    } else if (path === '/api/identity/users/user-1/reactivate' && options?.method === 'POST') {
      data = users[0]
    } else if (path === '/api/identity/users/user-1/access' && options?.method === 'PUT') {
      data = { ...users[0], ...JSON.parse(options.body ?? '{}') }
    } else if (path === '/api/identity/users/user-1/profile' && options?.method === 'PUT') {
      return {
        ok: false,
        status: 400,
        json: async () => ({ title: 'Validation failed', errors: { email: ['Email is already in use.'] } }),
      }
    } else {
      throw new Error(`Unexpected request: ${path}`)
    }
    return { ok: true, status: 200, json: async () => data }
  })
  const prototype = Object.getPrototypeOf(frameDocument.createElement('dialog'))
  prototype.showModal = function () { this.open = true }
  prototype.close = function () { this.open = false; this.onclose?.() }
  const scripts = ['workspace-list.js', 'directory.js'].map(file => readFileSync(`test/fixtures/stitch/${file}`, 'utf8')).join('\n')
  new Function('document', 'fetch', 'FormData', scripts + script)(
    frameDocument, fetch, FormData,
  )
  return { frameDocument, fetch }
}

describe('Administration screen', () => {
  afterEach(() => document.body.replaceChildren())

  it('paginates actual users at 25 per page and filters the full list', async () => {
    const { frameDocument } = setup()
    const page = within(frameDocument.body)
    await waitFor(() => expect(page.getByText('Showing 25 of 26')).toBeTruthy())
    expect(frameDocument.querySelectorAll('#users-tbody tr')).toHaveLength(25)
    fireEvent.click(page.getByRole('button', { name: 'Next' }))
    expect(page.getByText('User 26')).toBeTruthy()
    expect(page.getByText('Showing 1 of 26')).toBeTruthy()
    fireEvent.input(page.getByPlaceholderText(/search/i), { target: { value: 'User 26' } })
    expect(page.getByText('Showing 1 of 1')).toBeTruthy()
    expect(page.getByText('User 26')).toBeTruthy()
  })

  it('updates the active-user statistic after deactivation', async () => {
    const { frameDocument, fetch } = setup()
    const page = within(frameDocument.body)
    await waitFor(() => expect(page.getByRole('button', { name: 'Actions for User 01' })).toBeTruthy())
    expect(frameDocument.getElementById('active-users-count')?.textContent).toBe('26')
    const row = page.getByRole('button', { name: 'Actions for User 01' }).closest('tr')
    if (!row) throw new Error('User row not found')
    const actions = within(row).getByRole('button', { name: 'Actions for User 01' })
    fireEvent.mouseEnter(actions)
    const deactivate = page.getByRole('menuitem', { name: 'Deactivate User' })
    fireEvent.mouseLeave(actions, { relatedTarget: deactivate })
    expect(actions.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(deactivate)
    fireEvent.click(within(page.getByRole('dialog')).getByRole('button', { name: 'Deactivate User' }))
    await waitFor(() => expect(frameDocument.getElementById('active-users-count')?.textContent).toBe('25'))
    expect(fetch).toHaveBeenCalledWith('/api/identity/users/user-1/deactivate', { method: 'POST' })
    fireEvent.click(page.getByRole('button', { name: 'Actions for User 01' }))
    fireEvent.click(page.getByRole('menuitem', { name: 'Reactivate User' }))
    fireEvent.click(within(page.getByRole('dialog')).getByRole('button', { name: 'Reactivate User' }))
    await waitFor(() => expect(frameDocument.getElementById('active-users-count')?.textContent).toBe('26'))
  })

  it('saves access assignments and displays profile validation errors', async () => {
    const { frameDocument, fetch } = setup()
    const page = within(frameDocument.body)
    await waitFor(() => expect(page.getByRole('button', { name: 'Actions for User 01' })).toBeTruthy())
    const row = page.getByRole('button', { name: 'Actions for User 01' }).closest('tr')
    if (!row) throw new Error('User row not found')
    fireEvent.click(within(row).getByRole('button', { name: 'Actions for User 01' }))
    fireEvent.click(page.getByRole('menuitem', { name: 'Manage Access' }))
    fireEvent.submit(frameDocument.getElementById('manage-access-form')!)
    await waitFor(() => expect(fetch).toHaveBeenCalledWith(
      '/api/identity/users/user-1/access',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ systemRoleCodes: ['STAFF'], milestonePermissionCodes: [] }),
      }),
    ))
    await waitFor(() => expect(page.queryByRole('dialog')).toBeNull())
    const updatedRow = page.getByRole('button', { name: 'Actions for User 01' }).closest('tr')
    if (!updatedRow) throw new Error('Updated user row not found')
    fireEvent.click(within(updatedRow).getByRole('button', { name: 'Actions for User 01' }))
    fireEvent.click(page.getByRole('menuitem', { name: 'Edit User' }))
    fireEvent.submit(frameDocument.getElementById('edit-user-form')!)
    await waitFor(() => expect(within(page.getByRole('dialog')).getByRole('alert').textContent)
      .toBe('Email is already in use.'))
  })
})
