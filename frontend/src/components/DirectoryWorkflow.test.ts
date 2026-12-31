/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { fireEvent, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const script = (file: string) => readFileSync('test/fixtures/stitch/' + file, 'utf8')

function mount(screen: string, fetch: ReturnType<typeof vi.fn>) {
  const frame = document.createElement('iframe')
  document.body.appendChild(frame)
  const page = frame.contentDocument!
  page.body.innerHTML = new DOMParser().parseFromString(script('screens/' + screen + '.html'), 'text/html').body.innerHTML
  page.body.dataset.directory = screen.includes('brands') ? 'brand' : screen.includes('malls') ? 'mall' : 'store'
  const dialog = page.createElement('dialog')
  const prototype = Object.getPrototypeOf(dialog)
  prototype.showModal = function () { this.open = true }
  prototype.close = function () { this.remove() }
  const register = screen.includes('stores') ? 'stores-register.js' : 'directory-register.js'
  new Function('document', 'fetch', 'window', script('workspace-list.js') + script('directory.js') + script(register))(page, fetch, frame.contentWindow)
  return page
}

describe('Directory registers', () => {
  afterEach(() => document.body.replaceChildren())

  it.each([
    ['13-brands-register', 'brands', ['Brand Name', 'Brand Code', 'Status', 'Actions']],
    ['14-malls-register', 'malls', ['Mall Name', 'Mall Code', 'City', 'Address', 'Status', 'Actions']],
  ] as const)('loads live %s, edits and persists status changes', async (screen, path, columns) => {
    const row = {
      id: 'b1', name: 'Example', code: 'ABC', city: 'City', address: 'High Street',
      isActive: true, codeLocked: false, createdAt: '2026-01-01', updatedAt: '2026-02-01',
    }
    const fetch = vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/resources')) return Response.json({ contacts: [], files: [], stores: [] })
      if (url === '/api/identity/me') return Response.json({ permissions: ['directory.manage'] })
      if (url === '/api/' + path) return Response.json([row])
      if (init.method === 'PUT') {
        Object.assign(row, JSON.parse(String(init.body)))
        return new Response(null, { status: 204 })
      }
      return Response.json(row)
    })
    const page = mount(screen, fetch)
    const trigger = () => page.querySelector('.directory-trigger')!
    const action = (name: string) => {
      fireEvent.click(trigger())
      fireEvent.click([...page.querySelectorAll('.directory-menu button')].find(item => item.textContent === name)!)
    }
    const submit = () => fireEvent.submit(page.querySelector('dialog form')!)
    await waitFor(() => expect(trigger()).toBeTruthy())
    const heading = page.querySelector('main h2')!
    const count = page.getElementById('directory-heading-count')!
    const search = page.querySelector('main input')!
    expect(heading.textContent).toBe(path === 'brands' ? 'Brands' : 'Malls')
    expect(count.textContent).toBe('1')
    fireEvent.input(search, { target: { value: 'No matching record' } })
    expect(count.textContent).toBe('0')
    fireEvent.input(search, { target: { value: '' } })
    expect(count.textContent).toBe('1')
    expect([...page.querySelector('main table')!.querySelectorAll('th')].map(item => item.textContent)).toEqual(columns)
    action('View Details')
    await waitFor(() => expect(page.querySelector('#detail-title')?.textContent).toContain('Example'))
    expect(fetch).toHaveBeenCalledWith('/api/' + path + '/b1', expect.objectContaining({ method: 'GET' }))
    action('Edit')
    await waitFor(() => expect(page.querySelector('input[name=code]')).toBeTruthy())
    fireEvent.input(page.querySelector('input[name=code]')!, { target: { value: 'def' } })
    submit()
    await waitFor(() => expect(page.querySelector('tbody')?.textContent).toContain('DEF'))
    row.codeLocked = true
    action('Edit')
    if (path === 'brands') {
      await waitFor(() => expect(page.querySelector('input[name=code]')).toBeTruthy())
      fireEvent.input(page.querySelector('input[name=code]')!, { target: { value: 'ghi' } })
      submit()
      await waitFor(() => expect(page.querySelector('tbody')?.textContent).toContain('GHI'))
    } else {
      await waitFor(() => expect(page.querySelector('dialog')?.textContent).toContain('Code locked'))
      expect(page.querySelector('input[name=code]')).toBeNull()
      fireEvent.click(page.querySelector('dialog button')!)
    }
    action('Deactivate')
    submit()
    await waitFor(() => expect(page.querySelector('tbody')?.textContent).toContain('Inactive'))
    action('Activate')
    submit()
    await waitFor(() => expect(page.querySelector('tbody')?.textContent).toContain('Active'))
    expect(fetch).toHaveBeenCalledWith('/api/' + path + '/b1/status',
      expect.objectContaining({ method: 'PUT', body: '{"isActive":true}' }))
  })

  it('edits the Shop Number and closes and reopens the same Store', async () => {
    const store = { id: 's', brandId: 'b', mallId: 'm', brandName: 'Brand', mallName: 'Mall',
      storeCode: 'AF-ODC-165', shopNumber: '165', status: 0, storeType: 0 }
    const fetch = vi.fn(async (path: string, init: RequestInit) => {
      if (path === '/api/identity/me') return Response.json({ permissions: ['directory.manage'] })
      if (path === '/api/stores') return Response.json([store])
      if (init.method === 'PUT') {
        const data = JSON.parse(String(init.body))
        Object.assign(store, data)
        store.storeCode = 'AF-ODC-' + store.shopNumber
        return new Response(null, { status: 204 })
      }
      if (path === '/api/stores/s') return Response.json(store)
      return Response.json([])
    })
    const page = mount('12-stores-register', fetch)
    const action = async (name: string) => {
      await waitFor(() => expect(page.querySelector('.directory-trigger')).toBeTruthy())
      fireEvent.click(page.querySelector('.directory-trigger')!)
      const button = [...page.querySelectorAll('.directory-menu button')].find(item => item.textContent === name)
      expect(button).toBeTruthy()
      fireEvent.click(button!)
      await waitFor(() => expect(page.querySelector('dialog form')).toBeTruthy())
      if (name === 'Edit') fireEvent.input(page.querySelector('input[name=shopNumber]')!, { target: { value: '166' } })
      fireEvent.submit(page.querySelector('dialog form')!)
      await waitFor(() => expect(page.querySelector('dialog')).toBeNull())
    }
    await action('Edit')
    expect(page.querySelector('#stores-body')?.textContent).toContain('AF-ODC-166')
    await action('Mark as Open')
    await action('Close Store')
    expect(store.status).toBe(2)
    await action('Reopen')
    expect(store.status).toBe(1)
    expect(fetch).toHaveBeenCalledWith('/api/stores/s/status', expect.objectContaining({ method: 'PUT', body: '{"status":2}' }))
  })
})
