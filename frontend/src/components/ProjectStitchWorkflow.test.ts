import { observeColumns } from './WorkspaceTable'
/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs'
import { createEvent, fireEvent, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

function documentFor(screen: string) {
  const frame = document.createElement('iframe')
  document.body.appendChild(frame)
  const page = frame.contentDocument!
  const html = readFileSync(`test/fixtures/stitch/screens/${screen}.html`, 'utf8')
  page.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML
  new Function('document', 'MutationObserver', readFileSync('test/fixtures/stitch/workspace-list.js', 'utf8'))(page, MutationObserver)
  for (const dialog of page.querySelectorAll('dialog')) {
    dialog.showModal = () => { dialog.open = true }
    dialog.close = () => { dialog.open = false }
  }
  return page
}

function response(data: unknown, status = 200) {
  return { ok: status < 400, status, headers: { get: () => 'application/json' }, json: async () => data }
}

describe('Project Stitch workflow', () => {
  afterEach(() => document.body.replaceChildren())

  async function overview(data: Record<string, unknown>, failedPath?: string) {
    const page = documentFor('02-company-portfolio-overview')
    const fetch = async (path: string) => {
      if (path === failedPath) return response({}, 503)
      return response(data[path] ?? (path === '/api/surveys' ? { workOrders: [] } : []))
    }
    new Function('document', 'fetch', readFileSync('test/fixtures/stitch/portfolio-overview.js', 'utf8'))(page, fetch)
    await waitFor(() => expect(page.getElementById('overview-update')?.textContent).not.toBe('Loading…'))
    return page
  }

  it.each([['Aster & Finch', 2], ["Kiehl's", 1], ['Guerlain', 0]] as const)(
    'filters the register from the overview link for %s and clears it',
    async (brand, expected) => {
      const projects = ['Aster & Finch', "Kiehl's", 'Aster & Finch'].map((brandNameSnapshot, i) => ({
        id: 'p' + i, projectNumber: 'AF-ODC-2026-' + i, storeId: 's' + i, brandNameSnapshot,
        mallNameSnapshot: 'Mall', status: i, projectNature: 0, projectCategory: 0, openingDate: '2026-10-10',
      }))
      const home = await overview({
        '/api/projects/register': projects, '/api/project-reference/brands': [{ name: 'Guerlain' }],
      })
      const link = Array.from(home.querySelectorAll<HTMLAnchorElement>('a.brand-entry'))
        .find(row => row.firstElementChild?.textContent === brand)!
      expect(link.lastElementChild?.textContent).toBe(String(expected))
      expect(link.target).toBe('_top')
      const url = new URL(link.getAttribute('href')!, window.location.origin)
      expect(url.pathname).toBe('/projects')
      expect(url.searchParams.get('brand')).toBe(brand)
      const page = documentFor('03-projects-register')
      const frame = page.defaultView!
      const replaceState = vi.fn()
      const context = { location: url, top: { location: url, history: { replaceState } }, addEventListener: frame.addEventListener.bind(frame) }
      const script = readFileSync('test/fixtures/stitch/projects-register.js', 'utf8')
      new Function('document', 'window', 'fetch', script)(page, context, async () => response(projects))
      await waitFor(() => expect(page.getElementById('projects-heading-count')?.textContent).toBe(String(expected)))
      expect(page.getElementById('projects-heading')?.textContent).toBe('Projects')
      expect(page.querySelector('.filter-chip')?.textContent).toContain(brand)
      expect(page.querySelectorAll('#projects-body tr')).toHaveLength(expected)
      fireEvent.click(page.getElementById('clear-all-filters')!)
      expect(page.querySelectorAll('#projects-body tr')).toHaveLength(3)
      expect(replaceState.mock.calls.at(-1)?.[2].search).toBe('')
    },
  )

  it('counts overview projects separately from work orders', async () => {
    const now = new Date()
    const openingDate = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10)
    const page = await overview({
      '/api/projects/register': ['A', 'B', 'C', 'D'].map((id, i) => ({
        id, projectNumber: id, status: [0, 0, 1, 3][i], openingDate, brandNameSnapshot: 'Example',
      })),
      '/api/project-reference/brands': [{ name: 'Example' }, { name: 'Other' }],
      '/api/drawings': [{ projectId: 'A', stage: 'InitialDesign' }, { projectId: 'B', stage: 'ProductionOrder' }],
      '/api/production/orders': Array.from({ length: 2 }, () => ({ projectId: 'B', status: 'InProduction' })),
      '/api/surveys': { workOrders: [{ workOrder: { status: 'Completed' } }] },
    })
    const metric = (key: string) => page.getElementById('metric-' + key)?.textContent
    expect(['total', 'design', 'production', 'upcoming', 'paused', 'completed'].map(metric)).toEqual(['4', '1', '1', '2', '1', '1'])
    expect(metric('orders-progress')).toBe('2')
    expect(metric('surveys-completed')).toBe('1')
    expect(metric('drawings-progress')).toBe('1')
    expect(metric('drawings-completed')).toBe('1')
    expect(Array.from(page.querySelectorAll('a.brand-entry'), row => row.textContent)).toEqual(['Example4', 'Other0'])
  })

  it('packs project brands by their counts and keeps zero-project cards below', async () => {
    const page = await overview({
      '/api/projects/register': ['Large', 'Large', 'Small'].map((brandNameSnapshot, id) => ({ id, brandNameSnapshot })),
      '/api/project-reference/brands': [{ name: 'Empty' }],
    })
    const [large, small] = page.querySelectorAll<HTMLElement>('#brand-treemap .brand-tile')
    const size = (card: HTMLElement, dimension: string) => parseFloat(card.style.getPropertyValue('--' + dimension))
    expect(large.textContent).toBe('Large2')
    expect(small.textContent).toBe('Small1')
    expect(size(large, 'width') * size(large, 'height')).toBeCloseTo(2 * size(small, 'width') * size(small, 'height'))
    expect(size(large, 'width') + size(small, 'width')).toBeCloseTo(100)
    expect(page.querySelector('#brand-zero-grid .brand-entry')?.textContent).toBe('Empty0')
  })

  it('counts drawing completion once per project and includes orders that have entered production', async () => {
    const page = await overview({
      '/api/drawings': [
        { projectId: 'drawing-only', stage: 'ProductionOrder' },
        { projectId: 'drawing-only', stage: 'ProductionOrder' },
        { projectId: 'in-factory', stage: 'InitialDesign' },
        { projectId: 'still-drawing', stage: 'InitialDesign' },
        { projectId: 'still-drawing', stage: 'MallSigned' },
      ],
      '/api/production/orders': [
        { projectId: 'in-factory', status: 'InProduction' },
        { projectId: 'finished-order', status: 'Completed' },
        { projectId: 'cancelled-order', status: 'Cancelled' },
        { projectId: 'planned-order', status: 'Planned' },
      ],
    })

    expect(page.getElementById('metric-drawings-progress')?.textContent).toBe('1')
    expect(page.getElementById('metric-drawings-completed')?.textContent).toBe('3')
  })

  it('shows zero for empty overview data and distinguishes unavailable sources', async () => {
    const empty = await overview({})
    expect(Array.from(empty.querySelectorAll('[id^="metric-"]'), field => field.textContent)).toEqual(Array(12).fill('0'))
    expect(empty.getElementById('overview-update')?.hidden).toBe(true)
    expect(empty.getElementById('overview-update')?.textContent).toBe('')
    const partial = await overview({}, '/api/surveys')
    expect(partial.getElementById('metric-surveys-progress')?.textContent).toBe('—')
    expect(partial.getElementById('overview-update')?.textContent).toContain('Unable to load Surveys')
    expect(partial.getElementById('overview-update')?.hidden).toBe(false)
    expect(partial.getElementById('metric-total')?.textContent).toBe('0')
  })

  it('reloads overview metrics and replaces brand rows when refreshed', async () => {
    const data: Record<string, unknown> = {
      '/api/projects/register': [{ id: 'p1', status: 0, brandNameSnapshot: 'Example' }],
      '/api/drawings': [{ projectId: 'p1', stage: 'InitialDesign' }],
      '/api/surveys': { workOrders: [{ workOrder: { status: 'InProgress' } }] },
    }
    const page = await overview(data)
    expect(page.getElementById('metric-drawings-progress')?.textContent).toBe('1')
    expect(page.getElementById('metric-surveys-progress')?.textContent).toBe('1')

    data['/api/projects/register'] = [
      { id: 'p1', status: 0, brandNameSnapshot: 'Example' },
      { id: 'p2', status: 0, brandNameSnapshot: 'Example' },
    ]
    data['/api/drawings'] = [{ projectId: 'p1', stage: 'ProductionOrder' }]
    data['/api/surveys'] = { workOrders: [{ workOrder: { status: 'Completed' } }] }
    data['/api/production/orders'] = [{ projectId: 'p1', status: 'InProduction' }]
    page.dispatchEvent(new Event('projectnest:refresh-overview'))
    await waitFor(() => expect(page.getElementById('metric-total')?.textContent).toBe('2'))
    expect(page.getElementById('metric-drawings-completed')?.textContent).toBe('1')
    expect(page.getElementById('metric-surveys-completed')?.textContent).toBe('1')
    expect(page.getElementById('metric-orders-progress')?.textContent).toBe('1')
    expect(Array.from(page.querySelectorAll('a.brand-entry'), row => row.textContent)).toEqual(['Example2'])
    expect(page.body.textContent).not.toMatch(/Work Order status:|Completed with production drawings|Order status:/i)
  })

  it('groups linked projects by store ID across filters and store pages', async () => {
    const page = documentFor('12-stores-register')
    const stores = Array.from({ length: 28 }, (_, i) => ({
      id: 's' + i, brandId: 'b', brandName: 'Brand', mallId: 'm', mallName: 'Mall',
      storeCode: 'ST-' + String(i).padStart(6, '0'), shopNumber: 'L1-' + i, status: i % 3,
    }))
    const project = { projectNature: 0, projectCategory: 0, status: 0, openingDate: '2026-01-01' }
    const fetch = async (path: string) => {
      if (path === '/api/stores') return response(stores)
      if (path === '/api/malls') return response([{ id: 'm', city: 'Shanghai' }])
      if (path === '/api/identity/me') return response({ permissions: ['directory.view'] })
      if (path === '/api/projects/register') return response([
        { ...project, id: 'p1', storeId: 's1', projectNumber: 'P1' },
        { ...project, id: 'p2', storeId: 's25', projectNumber: 'P2' },
        ...Array.from({ length: 25 }, (_, index) => ({
          ...project, id: `linked-${index}`, storeId: 's1', projectNumber: `P1-${String(index).padStart(2, '0')}`,
        })),
      ])
      throw new Error(path)
    }
    new Function('document', 'fetch', readFileSync('test/fixtures/stitch/directory.js', 'utf8') +
      readFileSync('test/fixtures/stitch/stores-register.js', 'utf8'))(page, fetch)
    const rows = () => page.querySelectorAll('#stores-body > [data-store-row]')
    const details = (index: number) => rows()[index].nextElementSibling as HTMLElement
    const disclose = (index: number) => rows()[index].querySelector<HTMLButtonElement>('.store-disclosure')!
    await waitFor(() => expect(rows()).toHaveLength(25))
    expect(page.getElementById('stores-count')?.textContent).toBe('Showing 25 of 28')
    expect(details(0).hidden).toBe(true)
    expect(details(1).hidden).toBe(true)
    expect(details(0).querySelector('[data-detail-mall]')?.textContent).toContain('Shanghai')
    expect(disclose(0).textContent).toContain('ST-000000')
    expect([...rows()[0].querySelectorAll('td')].slice(1).map(cell => cell.textContent?.trim()))
      .toEqual(['Brand', 'Mall', 'L1-0', 'Pre-Opening', '⋮'])
    fireEvent.click(rows()[0].querySelector('button[aria-haspopup]')!)
    expect([...page.querySelectorAll('.directory-menu button')].map(button => button.textContent)).toEqual(['View Details'])
    fireEvent.keyDown(page.querySelector('.directory-menu button')!, { key: 'Escape' })
    expect(page.querySelector<HTMLElement>('.directory-menu')?.hidden).toBe(true)
    expect(details(0).querySelector('[data-linked-projects]')?.children).toHaveLength(0)
    fireEvent.click(disclose(1))
    expect(disclose(1).getAttribute('aria-controls')).toBe(details(1).id)
    expect(disclose(1).getAttribute('aria-expanded')).toBe('true')
    expect(details(0).hidden).toBe(true)
    expect(details(1).hidden).toBe(false)
    expect(details(1).querySelector('a')?.getAttribute('href')).toBe('/projects/p1')
    const linkedProjects = details(1).querySelector('[data-linked-projects]')!
    expect(linkedProjects.children).toHaveLength(25)
    fireEvent.click(within(details(1)).getByRole('button', { name: 'Next' }))
    expect(linkedProjects.children).toHaveLength(1)
    expect(linkedProjects.textContent).toContain('P1-24')
    fireEvent.click(rows()[0].querySelector('button[aria-haspopup]')!)
    fireEvent.click(page.querySelector('.directory-menu button')!)
    expect(details(0).hidden).toBe(false)
    expect(details(1).hidden).toBe(false)
    expect(page.querySelector('dialog')).toBeNull()
    fireEvent.click(disclose(1))
    expect(details(1).hidden).toBe(true)
    fireEvent.click(page.querySelector('#stores-pages button:last-child')!)
    expect(rows()).toHaveLength(3)
    expect(page.getElementById('stores-count')?.textContent).toBe('Showing 3 of 28')
    expect(details(0).hidden).toBe(true)
    fireEvent.click(rows()[0])
    expect(details(0).hidden).toBe(false)
    expect(details(0).querySelector('a')?.getAttribute('href')).toBe('/projects/p2')
    fireEvent.change(page.getElementById('store-project')!, { target: { value: 'p1' } })
    expect(rows()).toHaveLength(1)
    expect(rows()[0].textContent).toContain('L1-1')
    fireEvent.input(page.getElementById('store-search')!, { target: { value: 'P2' } })
    expect(rows()).toHaveLength(0)
    expect(page.querySelector('[data-store-details]')).toBeNull()
  })

  it('sets stable column widths and retains full text for asynchronously rendered register rows', async () => {
    const page = documentFor('12-stores-register')
    const table = page.querySelector<HTMLTableElement>('table[data-list-columns]')!
    const script = readFileSync('test/fixtures/stitch/workspace-list.js', 'utf8')
    new Function('document', 'MutationObserver', script)(page, MutationObserver)

    expect(Array.from(table.querySelectorAll('col'), col => col.getAttribute('data-list-col')))
      .toEqual(['store-id', 'name', 'name', 'code', 'status', 'actions'])
    expect(table.tHead!.rows[0].cells[5].classList.contains('workspace-list-actions-cell')).toBe(true)
    const row = table.tBodies[0].insertRow()
    const code = 'MALL-VERY-LONG-STORE-0042'
    const location = 'A very long mall name with a particular location inside the mall'
    for (const value of [code, 'Brand', location, 'Shop', 'Open', '⋮']) row.insertCell().textContent = value

    await waitFor(() => expect(row.cells[0].querySelector('.workspace-list-id')?.lastElementChild?.textContent).toBe('-0042'))
    expect(row.cells[0].textContent).toBe(code)
    expect(row.cells[0].title).toBe(code)
    expect(row.cells[0].dataset.listHeading).toBe('Store Code')
    expect(row.cells[2].title).toBe(location)
    expect(row.cells[2].dataset.listHeading).toBe('Mall')
    expect(row.cells[5].classList.contains('workspace-list-actions-cell')).toBe(true)
  })

  it('reserves space for the full date heading, caps Visit Type, and stacks only below the combined minimum', async () => {
    const page = documentFor('06-surveys-register')
    const view = page.defaultView!
    const table = page.querySelector<HTMLTableElement>('table[data-list-columns]')!
    const frame = table.parentElement!
    let width = 1080
    let resized = () => {}
    Object.defineProperty(frame, 'clientWidth', { get: () => width })
    Object.defineProperty(view, 'ResizeObserver', { value: class {
      constructor(notify: () => void) { resized = notify }
      observe() {}
      disconnect() {}
    } })
    vi.spyOn(view.HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      measureText: (value: string) => ({ width: value.length * 7 }),
    } as CanvasRenderingContext2D)
    for (const cell of table.tHead!.rows[0].cells) cell.style.paddingInline = '8px'
    const stop = observeColumns(table)
    const colWidth = (kind: string) => parseFloat(table.querySelector<HTMLElement>(`col[data-list-col="${kind}"]`)!.style.width)

    expect(colWidth('date')).toBeGreaterThanOrEqual('PLANNED DATE'.length * 7 + 16)
    expect(colWidth('visit')).toBeLessThanOrEqual(174)
    expect(table.classList.contains('workspace-list-stacked')).toBe(false)

    width = 900
    resized()
    await waitFor(() => expect(colWidth('visit')).toBeLessThan(174))
    expect(table.classList.contains('workspace-list-stacked')).toBe(false)
    expect(colWidth('date')).toBeGreaterThanOrEqual('PLANNED DATE'.length * 7 + 16)

    width = 600
    resized()
    await waitFor(() => expect(table.classList.contains('workspace-list-stacked')).toBe(true))
    stop?.()
  })

  it('shows the assigned designer name and keeps unassigned projects visible', async () => {
    const page = documentFor('03-projects-register')
    const common = {
      storeId: 's1', brandNameSnapshot: 'Brand', mallNameSnapshot: 'Mall',
      projectNature: 0, projectCategory: 0, status: 0, openingDate: '2026-10-10',
    }
    const fetch = vi.fn(async () => response([
      { ...common, id: 'p1', projectNumber: 'P1', responsibleDesignerId: 'd1', responsibleDesignerName: 'Lee Chen', productionStatus: 'Completed' },
      { ...common, id: 'p2', projectNumber: 'P2', responsibleDesignerId: null, responsibleDesignerName: null, productionStatus: null },
    ]))
    const script = readFileSync('test/fixtures/stitch/projects-register.js', 'utf8')
    new Function('document', 'fetch', script)(page, fetch)
    const names = () => Array.from(page.querySelectorAll('#projects-body td:nth-child(7)'), cell => cell.textContent)
    await waitFor(() => expect(names()).toEqual(['Lee Chen', 'Unassigned']))
    expect(fetch).toHaveBeenCalledWith('/api/projects/register')
    const table = page.querySelector('table')!
    const headers = table.tHead!.rows[0].cells
    expect([headers[0].textContent, headers[1].textContent, headers[7].textContent]).toEqual(['Proj. No. ↑', 'Status', 'Prod. Status'])
    const designerSort = headers[6].querySelector("button")!
    designerSort.click()
    designerSort.click()
    expect(names()).toEqual(["Unassigned", "Lee Chen"])
    expect(headers[6].getAttribute("aria-sort")).toBe("descending")
    headers[0].querySelector("button")!.click()
    expect(Array.from(table.tBodies[0].rows, row => [row.cells[1].textContent, row.cells[7].textContent]))
      .toEqual([['Active', 'Completed'], ['Active', '-']])
    expect(table.querySelectorAll('.project-production-status')).toHaveLength(3)
    expect(table.querySelector('td.project-production-status')?.childElementCount).toBe(0)
    const actions = within(page.body).getByRole('button', { name: 'Actions for P1' })
    fireEvent.mouseEnter(actions)
    const menu = page.getElementById('project-actions')!
    expect(menu.hidden).toBe(false)
    expect(page.getElementById('project-edit')?.getAttribute('href')).toBe('/projects/new?edit=p1')
    fireEvent.mouseLeave(actions, { relatedTarget: menu })
    expect(menu.hidden).toBe(false)
    fireEvent.mouseLeave(menu)
    expect(menu.hidden).toBe(true)
    fireEvent.change(page.getElementById('filter-designer')!, { target: { value: 'Assigned' } })
    expect(names()).toEqual(['Lee Chen'])
  })

  it('paginates live projects and resets pagination when filters change', async () => {
    const page = documentFor('03-projects-register')
    const projects = Array.from({ length: 52 }, (_, index) => ({
      id: `project-${index + 1}`,
      projectNumber: `AF-ODC-2026-${String(index + 1).padStart(3, '0')}`,
      storeId: 'store-1',
      brandNameSnapshot: 'Example Brand',
      mallNameSnapshot: 'Example Mall',
      shopNumber: 'A01',
      projectNature: 0,
      projectCategory: 0,
      counterType: 3,
      status: 0,
      openingDate: '2026-10-10',
      createdAt: '2026-01-01T00:00:00Z',
    }))
    const fetch = vi.fn(async () => response(projects))
    const script = readFileSync('test/fixtures/stitch/projects-register.js', 'utf8')
    new Function('document', 'fetch', script)(page, fetch)
    await waitFor(() => expect(page.getElementById('projects-count')?.textContent).toBe('Showing 25 of 52'))
    const nav = within(page.querySelector('nav[aria-label="Pagination"]')!)
    expect(page.getElementById('projects-body')?.textContent).toContain('AF-ODC-2026-001')
    expect(page.getElementById('projects-body')?.textContent).not.toContain('AF-ODC-2026-026')
    expect((nav.getByRole('button', { name: 'Previous' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(nav.getByRole('button', { name: '2' }))
    expect(page.getElementById('projects-count')?.textContent).toBe('Showing 25 of 52')
    expect(page.getElementById('projects-body')?.textContent).toContain('AF-ODC-2026-026')
    const projectLink = within(page.getElementById('projects-body')!).getByRole('link', { name: 'AF-ODC-2026-026' })
    expect(projectLink.getAttribute('href')).toBe('/projects/project-26')
    fireEvent.click(nav.getByRole('button', { name: 'Next' }))
    expect(page.getElementById('projects-count')?.textContent).toBe('Showing 2 of 52')
    expect((nav.getByRole('button', { name: 'Next' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(nav.getByRole('button', { name: 'Previous' }))
    expect(page.getElementById('projects-count')?.textContent).toBe('Showing 25 of 52')
    fireEvent.input(page.getElementById('project-search')!, { target: { value: 'AF-ODC-2026-052' } })
    expect(page.getElementById('projects-count')?.textContent).toBe('Showing 1 of 1')
    expect(page.getElementById('projects-body')?.textContent).toContain('AF-ODC-2026-052')
    fireEvent.click(page.getElementById('clear-all-filters')!)
    expect(page.getElementById('projects-count')?.textContent).toBe('Showing 25 of 52')
    fireEvent.change(page.getElementById('filter-brand')!, { target: { value: 'Example Brand' } })
    expect(page.getElementById('projects-count')?.textContent).toBe('Showing 25 of 52')
    fireEvent.input(page.getElementById('filter-opening-date-from')!, { target: { value: '2026-10-01' } })
    fireEvent.input(page.getElementById('filter-opening-date-to')!, { target: { value: '2026-09-30' } })
    expect(page.getElementById('project-filter-error')?.textContent).toContain('on or after')
    expect(page.getElementById('projects-count')?.textContent).toBe('Showing 0 of 0')
    fireEvent.input(page.getElementById('filter-opening-date-to')!, { target: { value: '2026-10-31' } })
    expect(page.getElementById('project-filter-error')?.textContent).toBe('')
    expect(page.getElementById('projects-count')?.textContent).toBe('Showing 25 of 52')
    expect(fetch).toHaveBeenCalledWith('/api/projects/register')
  })

  it('shows an empty state for an empty project register', async () => {
    const page = documentFor('03-projects-register')
    const script = readFileSync('test/fixtures/stitch/projects-register.js', 'utf8')
    new Function('document', 'fetch', script)(page, async () => response([]))
    await waitFor(() => expect(page.getElementById('projects-status')?.textContent).toBe('No projects recorded.'))
    expect(page.getElementById('projects-count')?.textContent).toBe('Showing 0 of 0')
  })

  it('reports an API failure without showing sample records or pagination', async () => {
    const page = documentFor('03-projects-register')
    const script = readFileSync('test/fixtures/stitch/projects-register.js', 'utf8')
    new Function('document', 'fetch', script)(page, async () => response({}, 503))
    await waitFor(() => expect(page.getElementById('projects-status')?.textContent).toContain('503'))
    expect(page.querySelectorAll('#projects-body tr')).toHaveLength(0)
    expect((page.getElementById('projects-footer') as HTMLElement).hidden).toBe(true)
    expect(page.getElementById('projects-status')?.getAttribute('role')).toBe('alert')
  })

  it('filters stores, copies selected contacts, and creates a project with actual IDs', async () => {
    const page = documentFor('04-create-project')
    const assign = vi.fn()
    let createAttempts = 0
    let finishCreate: (result: ReturnType<typeof response>) => void = () => {}
    const fetch = vi.fn(async (path: string, options?: { method?: string; body?: string }) => {
      if (path === '/api/project-reference/brands') return response([{ id: 'b1', name: 'Brand', code: 'AF' }])
      if (path === '/api/project-reference/malls') return response([{ id: 'm1', name: 'Mall', code: 'ODC' }])
      if (path === '/api/project-reference/designers') return response([{ id: 'd1', name: 'Designer' }])
      if (path === '/api/stores' && options?.method === 'POST') return response({
        id: 's2', brandId: 'b1', mallId: 'm1', storeCode: 'AF-ODC-A2', shopNumber: 'A2', storeType: 0, status: 1,
      }, 201)
      if (path === '/api/stores') return response([
        { id: 's1', brandId: 'b1', mallId: 'm1', storeCode: 'AF-ODC-A1', shopNumber: 'A1', storeType: 0 },
        { id: 'beauty', brandId: 'b1', mallId: 'm1', storeCode: 'AF-ODC-A4', shopNumber: 'A4', storeType: 1 },
        { id: 'closed', brandId: 'b1', mallId: 'm1', storeCode: 'AF-ODC-A3', shopNumber: 'A3', storeType: 0, status: 2 },
        { id: 'other', brandId: 'b1', mallId: 'other', storeCode: 'OTHER', shopNumber: 'B1', storeType: 0 },
      ])
      if (path === '/api/project-reference/contacts?brandId=b1') return response([
        { id: 'c1', name: 'Contact', position: 'Lead', phone: '123', email: 'contact@example.test' },
      ])
      if (path === '/api/projects' && options?.method === 'POST') {
        createAttempts += 1
        if (createAttempts === 1) return response({ errors: { storeId: ['Mall is inactive.'] } }, 400)
        return await new Promise<ReturnType<typeof response>>((resolve) => { finishCreate = resolve })
      }
      throw new Error(`Unexpected request: ${path}`)
    })
    const script = readFileSync('test/fixtures/stitch/project-create.js', 'utf8')
    new Function('document', 'fetch', 'window', 'Option', script)(page, fetch, { top: { location: { assign } } }, Option)
    await waitFor(() => expect(page.querySelectorAll('#brand-select option')).toHaveLength(2))
    const counterFields = ['existing-counter-relation-field', 'existing-counter-removal-field']
      .map((id) => page.getElementById(id) as HTMLElement)
    expect(counterFields.every((element) => element.style.display === 'none')).toBe(true)
    fireEvent.click(page.querySelector('input[name="has_existing_counter"][value="Yes"]')!)
    expect(counterFields.every((element) => element.style.display !== 'none')).toBe(true)
    expect((page.getElementById('existing-counter-relation') as HTMLSelectElement).disabled).toBe(false)
    fireEvent.click(page.querySelector('input[name="has_existing_counter"][value="No"]')!)
    expect(counterFields.every((element) => element.style.display === 'none')).toBe(true)
    expect((page.getElementById('existing-counter-relation') as HTMLSelectElement).disabled).toBe(true)
    fireEvent.change(page.getElementById('brand-select')!, { target: { value: 'b1' } })
    fireEvent.change(page.getElementById('mall-select')!, { target: { value: 'm1' } })
    expect(page.querySelectorAll('#store-select option')).toHaveLength(3)
    const category = page.getElementById('project-category-display') as HTMLInputElement
    expect(category.readOnly).toBe(true)
    expect(category.value).toBe('')
    fireEvent.change(page.getElementById('store-select')!, { target: { value: 'beauty' } })
    expect(category.value).toBe('Independent Beauty Room')
    expect(page.getElementById('category-dependent-section')?.style.display).toBe('none')
    fireEvent.change(page.getElementById('store-select')!, { target: { value: '' } })
    expect(category.value).toBe('')
    fireEvent.change(page.getElementById('store-select')!, { target: { value: 's1' } })
    expect(category.value).toBe('Permanent Counter')
    expect(page.getElementById('category-dependent-section')?.style.display).toBe('')
    expect((page.getElementById('shop-number') as HTMLInputElement).value).toBe('A1')
    expect((page.getElementById('shop-number') as HTMLInputElement).readOnly).toBe(true)
    fireEvent.click(page.getElementById('create-new-store-open')!)
    expect(page.querySelectorAll('#store-select option')[1].textContent).toBe('AF-ODC-A1')
    expect((page.getElementById('new-store-code') as HTMLInputElement).readOnly).toBe(true)
    fireEvent.input(page.getElementById('new-store-shop')!, { target: { value: 'A2' } })
    expect((page.getElementById('new-store-code') as HTMLInputElement).value).toBe('AF-ODC-A2')
    fireEvent.change(page.getElementById('new-store-type')!, { target: { value: 'Permanent Counter' } })
    const status = page.getElementById('new-store-status') as HTMLSelectElement
    expect(status.value).toBe('0')
    expect(Array.from(status.options, option => option.text)).toEqual(['Pre-Opening', 'Open'])
    fireEvent.change(status, { target: { value: '1' } })
    fireEvent.submit(page.getElementById('new-store-form')!)
    await waitFor(() => expect((page.getElementById('store-select') as HTMLSelectElement).value).toBe('s2'))
    const createStore = fetch.mock.calls.find(([path, options]) => path === '/api/stores' && options?.method === 'POST')
    expect(JSON.parse(createStore![1]!.body!)).toEqual({
      brandId: 'b1', mallId: 'm1', shopNumber: 'A2', storeType: 0, status: 1,
    })
    expect((page.getElementById('shop-number') as HTMLInputElement).value).toBe('A2')
    fireEvent.click(page.querySelector('[data-contact-owner="brand"]')!)
    await waitFor(() => expect(page.querySelector('#contact-options button')).toBeTruthy())
    fireEvent.click(page.querySelector('#contact-options button')!)
    const openingDate = page.getElementById('opening-date') as HTMLInputElement
    expect(openingDate.type).toBe('date')
    const typed = createEvent.keyDown(openingDate, { key: '2', cancelable: true })
    fireEvent(openingDate, typed)
    expect(typed.defaultPrevented).toBe(true)
    fireEvent.change(page.getElementById('opening-date')!, { target: { value: '2026-04-18' } })
    fireEvent.change(page.getElementById('counter-type')!, { target: { value: 'Wall Counter' } })
    fireEvent.change(page.getElementById('responsible-designer')!, { target: { value: 'd1' } })
    const brandShare = page.getElementById('brand-pct') as HTMLInputElement
    const mallShare = page.getElementById('mall-pct') as HTMLInputElement
    fireEvent.input(brandShare, { target: { value: '30.1' } })
    expect(mallShare.value).toBe('69.9')
    fireEvent.change(mallShare, { target: { value: '66.5' } })
    expect(brandShare.value).toBe('33.5')
    for (const id of ['initial-area', 'measured-area']) {
      const input = page.getElementById(id) as HTMLInputElement
      expect(input.type).toBe('number')
      expect(input.step).toBe('any')
      expect(input.parentElement?.textContent).toContain('㎡')
    }
    fireEvent.change(page.getElementById('initial-area')!, { target: { value: '12.5' } })
    fireEvent.change(page.getElementById('measured-area')!, { target: { value: '13.75' } })
    fireEvent.submit(page.getElementById('create-project-form')!)
    await waitFor(() => expect(page.getElementById('project-form-error')?.textContent).toBe('Mall is inactive.'))
    fireEvent.submit(page.getElementById('create-project-form')!)
    fireEvent.submit(page.getElementById('create-project-form')!)
    expect(createAttempts).toBe(2)
    finishCreate(response({ id: 'created-id', projectNumber: 'AF-ODC-2026-001' }, 201))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/projects/created-id'))
    const create = fetch.mock.calls.find(([path]) => path === '/api/projects')
    expect(JSON.parse(create![1]!.body!)).toMatchObject({
      brandId: 'b1', mallId: 'm1', storeId: 's2', responsibleDesignerId: 'd1', projectCategory: 0, counterType: 3,
      openingDate: '2026-04-18',
      brandPaymentPercentage: 33.5, mallPaymentPercentage: 66.5,
      initialArea: 12.5, measuredArea: 13.75,
      brandContactName: 'Contact', brandContactPosition: 'Lead',
    })
    expect(JSON.parse(create![1]!.body!)).not.toHaveProperty('shopNumber')
  })

  it('uses the red error color for required markers on all Stitch screens', () => {
    let markerCount = 0
    for (const screen of readdirSync('test/fixtures/stitch/screens').filter((name) => name.endsWith('.html'))) {
      const html = readFileSync(`test/fixtures/stitch/screens/${screen}`, 'utf8')
      const page = new DOMParser().parseFromString(html, 'text/html')
      for (const marker of page.querySelectorAll('span')) {
        if (marker.textContent?.trim() !== '*') continue
        markerCount++
        expect(marker.classList.contains('text-error'), `${screen}: ${marker.outerHTML}`).toBe(true)
      }
    }
    expect(markerCount).toBeGreaterThan(0)
  })

  it('only shows dependent fields while their conditions are satisfied', async () => {
    const page = documentFor('04-create-project')
    const script = readFileSync('test/fixtures/stitch/project-create.js', 'utf8')
    const references: Record<string, unknown> = {
      '/api/project-reference/brands': [{ id: 'b1', name: 'Brand', code: 'AF' }],
      '/api/project-reference/malls': [{ id: 'm1', name: 'Mall', code: 'ODC' }],
      '/api/stores': [{ id: 's1', brandId: 'b1', mallId: 'm1', storeCode: 'AF-ODC-165', shopNumber: '165', storeType: 0 }],
    }
    new Function('document', 'fetch', 'window', 'Option', script)(
      page, async (path: string) => response(references[path] ?? []), { top: { location: { assign: vi.fn() } } }, Option,
    )
    const field = (id: string) => page.getElementById(id) as HTMLElement
    const input = (id: string) => page.getElementById(id) as HTMLInputElement
    expect(field('integrated-beauty-room-field').style.display).toBe('none')
    expect(field('conditional-notes-field').style.display).toBe('none')
    expect(field('existing-counter-note-field').style.display).toBe('none')

    await waitFor(() => expect(page.querySelectorAll('#brand-select option')).toHaveLength(2))
    fireEvent.change(field('brand-select'), { target: { value: 'b1' } })
    fireEvent.change(field('mall-select'), { target: { value: 'm1' } })
    fireEvent.change(field('store-select'), { target: { value: 's1' } })
    fireEvent.change(field('counter-type'), { target: { value: 'Wall Counter' } })
    expect(field('integrated-beauty-room-field').style.display).not.toBe('none')
    fireEvent.click(input('integrated-beauty-room'))
    fireEvent.change(field('counter-type'), { target: { value: 'Full Island' } })
    expect(field('integrated-beauty-room-field').style.display).toBe('none')
    expect(input('integrated-beauty-room').disabled).toBe(true)
    fireEvent.change(field('counter-type'), { target: { value: 'Wall Counter' } })
    expect(input('integrated-beauty-room').checked).toBe(true)

    fireEvent.click(input('temp-counter-required'))
    expect(field('conditional-notes-field').style.display).not.toBe('none')
    fireEvent.click(input('temp-counter-required'))
    expect(field('conditional-notes-field').style.display).toBe('none')

    fireEvent.click(page.querySelector('input[name="has_existing_counter"][value="Yes"]')!)
    expect(field('existing-counter-note-field').style.display).toBe('none')
    fireEvent.click(input('requires-removal'))
    expect(field('existing-counter-note-field').style.display).not.toBe('none')
    fireEvent.click(page.querySelector('input[name="has_existing_counter"][value="No"]')!)
    expect(field('existing-counter-note-field').style.display).toBe('none')
    expect(input('existing-counter-note').disabled).toBe(true)
  })

  it('rejects duplicate Stores and lets the user correct the Shop Number', async () => {
    const page = documentFor('04-create-project')
    const fetch = vi.fn(async (path: string, _options?: { method?: string }) => {
      if (path === '/api/project-reference/brands') return response([{ id: 'b1', name: 'Brand', code: 'AF' }])
      if (path === '/api/project-reference/malls') return response([{ id: 'm1', name: 'Mall', code: 'ODC' }])
      if (path === '/api/stores' && _options?.method === 'POST') return response({ errors: { shopNumber: ['Duplicate Store.'] } }, 400)
      return response([])
    })
    const script = readFileSync('test/fixtures/stitch/project-create.js', 'utf8')
    new Function('document', 'fetch', 'window', 'Option', script)(
      page, fetch, { top: { location: { assign: vi.fn() } } }, Option,
    )
    await waitFor(() => expect(page.querySelectorAll('#brand-select option')).toHaveLength(2))
    fireEvent.change(page.getElementById('brand-select')!, { target: { value: 'b1' } })
    fireEvent.change(page.getElementById('mall-select')!, { target: { value: 'm1' } })
    fireEvent.click(page.getElementById('create-new-store-open')!)
    fireEvent.input(page.getElementById('new-store-shop')!, { target: { value: '165' } })
    fireEvent.change(page.getElementById('new-store-type')!, { target: { value: 'Permanent Counter' } })
    fireEvent.submit(page.getElementById('new-store-form')!)
    await waitFor(() => expect(page.getElementById('new-store-error')?.textContent).toContain('Duplicate Store.'))
    expect((page.querySelector('#new-store-form button[type="submit"]') as HTMLButtonElement).disabled).toBe(false)
  })

  it('explains when no eligible Designer is available', async () => {
    const page = documentFor('04-create-project')
    const fetch = vi.fn(async () => response([]))
    const script = readFileSync('test/fixtures/stitch/project-create.js', 'utf8')
    new Function('document', 'fetch', 'window', 'Option', script)(
      page, fetch, { top: { location: { assign: vi.fn() } } }, Option,
    )
    await waitFor(() => expect(page.getElementById('designer-options-status')?.textContent)
      .toContain('No active users with the Designer job position'))
    expect((page.getElementById('responsible-designer') as HTMLSelectElement).disabled).toBe(true)
    expect((page.querySelector('button[form="create-project-form"]') as HTMLButtonElement).disabled).toBe(false)
  })

  it('binds real project data and shows a retry if the timeline is unavailable', async () => {
    const page = documentFor('05-project-overview')
    const fetch = vi.fn(async (path: string) => {
      if (path === '/api/projects/p1') return response({
        projectNumber: 'S-001', brandNameSnapshot: 'Real Brand', mallNameSnapshot: 'Real Mall',
        status: 0, projectNature: 1, projectCategory: 0, openingDate: '2026-04-18',
        initialArea: 12, measuredArea: null, counterType: 3, responsibleDesignerId: null,
      })
      if (path === '/api/identity/me') return response({ permissions: [] })
      if (path === '/api/projects/p1/workspace') return response({
        responsibleDesignerName: null, assignments: [], history: [],
      })
      if (path === '/api/projects/p1/timeline') return response({}, 403)
      throw new Error(`Unexpected request: ${path}`)
    })
    const script = readFileSync('test/fixtures/stitch/directory.js', 'utf8') + readFileSync('test/fixtures/stitch/project-overview.js', 'utf8')
    new Function('document', 'fetch', 'window', script)(page, fetch, { location: { search: '?projectId=p1' }, addEventListener() {} })
    await waitFor(() => expect(page.getElementById('activity-status')?.textContent).toContain('Unable to load operational activity'))
    expect(JSON.parse(page.getElementById('project-overview-header')!.dataset.project!)).toMatchObject({ projectNumber: 'S-001', brandNameSnapshot: 'Real Brand', mallNameSnapshot: 'Real Mall' })
    expect(page.getElementById('project-key-facts')?.textContent).toContain('Unassigned')
    expect(page.getElementById('project-key-facts')?.textContent).toContain('12 m² / —')
    expect(page.querySelector('#project-timeline tbody')?.children).toHaveLength(0)
  })

  it('displays only live timeline and history records', async () => {
    const page = documentFor('05-project-overview')
    const fetch = vi.fn(async (path: string) => {
      if (path === '/api/projects/p1') return response({
        projectNumber: 'S-001', brandNameSnapshot: 'Brand', mallNameSnapshot: 'Mall',
        status: 0, projectNature: 0, projectCategory: 0, responsibleDesignerId: 'd1',
      })
      if (path === '/api/identity/me') return response({ permissions: [] })
      if (path === '/api/projects/p1/workspace') return response({
        responsibleDesignerName: 'Real Designer', workshops: [{ name: 'Carpentry', owner: 'Sam Lee', ownerId: 'u1' }], assignments: [{ id: 'a1', userId: 'u1', stage: 'Factory', name: 'Sam Lee' }],
        history: [{ event: 'Stage assignment', detail: 'Factory · Sam Lee', actor: 'Manager', at: '2026-01-01' }],
      })
      if (path === '/api/projects/p1/timeline') return response({
        responsibleDesignerName: 'Real Designer',
        surveyStatus: 'InProgress', designStatus: 'NotStarted', productionStatus: 'NotStarted',
        surveyWorkOrders: [{ surveyNumber: 8, surveyType: 'FollowUpSurvey', status: 'InProgress', createdAt: '2026-01-01' }],
        drawingRevisions: [], productionOrders: [],
      })
      throw new Error(`Unexpected request: ${path}`)
    })
    const script = readFileSync('test/fixtures/stitch/directory.js', 'utf8') + readFileSync('test/fixtures/stitch/project-overview.js', 'utf8')
    new Function('document', 'fetch', 'window', script)(page, fetch, { location: { search: '?projectId=p1' }, addEventListener() {} })
    await waitFor(() => expect(page.getElementById('project-timeline')?.textContent).toContain('SV008-S-001 · Follow Up Survey'))
    expect(page.getElementById('project-key-facts')?.textContent).toContain('Real Designer')
    expect(page.querySelector('#project-timeline tbody')?.children).toHaveLength(1)
    expect(page.getElementById('stage-assignments')?.textContent).toContain('Real Designer')
    expect(page.getElementById('stage-assignments')?.textContent).toContain('CarpentrySam Lee')
    expect(page.getElementById('staff-members')?.textContent).toContain('Carpentry · Sam Lee')
    expect(page.getElementById('project-history')?.textContent).toContain('Manager')
    expect(page.getElementById('project-operational-cards')).toBeNull()
  })
})
