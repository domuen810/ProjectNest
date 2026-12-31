/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs'
import { fireEvent, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const script = readFileSync('test/fixtures/stitch/preview-notice.js', 'utf8')

function setup(response: Promise<{ ok: boolean; status: number }>) {
  const frame = window.document.createElement('iframe')
  window.document.body.appendChild(frame)
  const document = frame.contentDocument!
  document.body.innerHTML = '<header><span data-workspace-account></span></header>'
  const navigate = vi.fn()
  const fetch = vi.fn(() => response)
  const frameWindow = { self: {}, top: { location: { assign: navigate } } }
  new Function('document', 'window', 'fetch', script)(document, frameWindow, fetch)
  const avatar = within(document.body).getByRole('button', { name: 'Open account menu' })
  return { document, avatar, navigate, fetch }
}

describe('Stitch account menu', () => {
  afterEach(() => window.document.body.replaceChildren())

  it('is available on each Stitch workspace screen', () => {
    const screens = readdirSync('test/fixtures/stitch/screens').filter((name) => name.endsWith('.html'))
    for (const screen of screens) {
      const html = readFileSync(`test/fixtures/stitch/screens/${screen}`, 'utf8')
      const document = new DOMParser().parseFromString(html, 'text/html')
      expect(document.querySelector('header [data-workspace-account]'), screen).not.toBeNull()
      expect(document.querySelector('header img[src^="data:image"], header button[aria-label="Notifications"], header button[aria-label="Help"]'), screen).toBeNull()
      expect(document.querySelector('script[src="../preview-notice.js"]'), screen).not.toBeNull()
    }
  })

  it('opens by keyboard and closes with Escape from the menu', () => {
    const { document, avatar } = setup(Promise.resolve({ ok: true, status: 204 }))
    fireEvent.keyDown(avatar, { key: 'Enter' })
    expect(avatar.getAttribute('aria-expanded')).toBe('true')
    const logout = within(document.body).getByRole('menuitem', { name: 'Log out' })
    fireEvent.keyDown(logout, { key: 'Escape' })
    expect(avatar.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(avatar)
  })

  it.each([204, 401])('redirects after successful or expired-session logout (%i)', async (status) => {
    const { document, avatar, fetch, navigate } = setup(Promise.resolve({ ok: status === 204, status }))
    fireEvent.click(avatar)
    fireEvent.click(within(document.body).getByRole('menuitem', { name: 'Log out' }))
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/login'))
    expect(fetch).toHaveBeenCalledWith('/api/identity/logout', { method: 'POST' })
  })

  it('reports logout failures and permits retry', async () => {
    const { document, avatar, navigate } = setup(Promise.resolve({ ok: false, status: 500 }))
    fireEvent.click(avatar)
    fireEvent.click(within(document.body).getByRole('menuitem', { name: 'Log out' }))
    await waitFor(() => expect(within(document.body).getByRole('alert').textContent)
      .toBe('Unable to log out. Please try again.'))
    expect(within(document.body).getByRole('menuitem', { name: 'Log out' }).hasAttribute('disabled')).toBe(false)
    expect(navigate).not.toHaveBeenCalled()
  })
})
