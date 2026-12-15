/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { fireEvent, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

function documentFor(screen: string) {
  const frame = document.createElement('iframe')
  document.body.appendChild(frame)
  const page = frame.contentDocument!
  const html = readFileSync(`public/stitch/screens/${screen}.html`, 'utf8')
  page.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML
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

  it('filters stores, copies selected contacts, and creates a project with actual IDs', async () => {
    const page = documentFor('04-create-project')
    const assign = vi.fn()
    let createAttempts = 0
    let finishCreate: (result: ReturnType<typeof response>) => void = () => {}
    const fetch = vi.fn(async (path: string, options?: { method?: string; body?: string }) => {
      if (path === '/api/project-reference/brands') return response([{ id: 'b1', name: 'Brand' }])
      if (path === '/api/project-reference/malls') return response([{ id: 'm1', name: 'Mall' }])
      if (path === '/api/project-reference/designers') return response([{ id: 'd1', name: 'Designer' }])
      if (path === '/api/stores' && options?.method === 'POST') return response({
        id: 's2', brandId: 'b1', mallId: 'm1', storeCode: 'ST-000002', shopNumber: 'A2', storeType: 0,
      }, 201)
      if (path === '/api/stores') return response([
        { id: 's1', brandId: 'b1', mallId: 'm1', storeCode: 'CODE', shopNumber: 'A1', storeType: 0 },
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
    const script = readFileSync('public/stitch/project-create.js', 'utf8')
    new Function('document', 'fetch', 'window', 'Option', script)(page, fetch, { top: { location: { assign } } }, Option)
    await waitFor(() => expect(page.querySelectorAll('#brand-select option')).toHaveLength(2))
    const counterFields = ['existing-counter-relation-field', 'existing-counter-removal-field', 'existing-counter-note-field']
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
    expect(page.querySelectorAll('#store-select option')).toHaveLength(2)
    fireEvent.change(page.getElementById('store-select')!, { target: { value: 's1' } })
    expect((page.getElementById('shop-number') as HTMLInputElement).value).toBe('A1')
    expect((page.getElementById('shop-number') as HTMLInputElement).readOnly).toBe(true)
    fireEvent.click(page.getElementById('create-new-store-open')!)
    expect(page.getElementById('new-store-code')).toBeNull()
    fireEvent.change(page.getElementById('new-store-shop')!, { target: { value: 'A2' } })
    fireEvent.change(page.getElementById('new-store-type')!, { target: { value: 'Permanent Counter' } })
    fireEvent.submit(page.getElementById('new-store-form')!)
    await waitFor(() => expect((page.getElementById('store-select') as HTMLSelectElement).value).toBe('s2'))
    const createStore = fetch.mock.calls.find(([path, options]) => path === '/api/stores' && options?.method === 'POST')
    expect(JSON.parse(createStore![1]!.body!)).toEqual({ brandId: 'b1', mallId: 'm1', shopNumber: 'A2', storeType: 0 })
    expect((page.getElementById('shop-number') as HTMLInputElement).value).toBe('A2')
    fireEvent.click(page.querySelector('[data-contact-owner="brand"]')!)
    await waitFor(() => expect(page.querySelector('#contact-options button')).toBeTruthy())
    fireEvent.click(page.querySelector('#contact-options button')!)
    fireEvent.change(page.getElementById('opening-date')!, { target: { value: '2026-04-18' } })
    fireEvent.change(page.getElementById('counter-type')!, { target: { value: 'Wall Counter' } })
    fireEvent.change(page.getElementById('responsible-designer')!, { target: { value: 'd1' } })
    fireEvent.change(page.getElementById('brand-pct')!, { target: { value: '33.5' } })
    fireEvent.change(page.getElementById('mall-pct')!, { target: { value: '66.5' } })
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
    finishCreate(response({ id: 'created-id', projectNumber: 'CODE-001' }, 201))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/projects/created-id'))
    const create = fetch.mock.calls.find(([path]) => path === '/api/projects')
    expect(JSON.parse(create![1]!.body!)).toMatchObject({
      storeId: 's2', responsibleDesignerId: 'd1', counterType: 3,
      brandPaymentPercentage: 33.5, mallPaymentPercentage: 66.5,
      initialArea: 12.5, measuredArea: 13.75,
      brandContactName: 'Contact', brandContactPosition: 'Lead',
    })
    expect(JSON.parse(create![1]!.body!)).not.toHaveProperty('shopNumber')
  })

  it('explains when no eligible Designer is available', async () => {
    const page = documentFor('04-create-project')
    const fetch = vi.fn(async () => response([]))
    const script = readFileSync('public/stitch/project-create.js', 'utf8')
    new Function('document', 'fetch', 'window', 'Option', script)(
      page, fetch, { top: { location: { assign: vi.fn() } } }, Option,
    )
    await waitFor(() => expect(page.getElementById('designer-options-status')?.textContent)
      .toContain('No active users with the Designer job position'))
    expect((page.getElementById('responsible-designer') as HTMLSelectElement).disabled).toBe(true)
    expect((page.querySelector('button[form="create-project-form"]') as HTMLButtonElement).disabled).toBe(false)
  })

  it('binds real project data and clearly labels unavailable timeline examples', async () => {
    const page = documentFor('05-project-overview')
    const fetch = vi.fn(async (path: string) => {
      if (path === '/api/projects/p1') return response({
        projectNumber: 'S-001', brandNameSnapshot: 'Real Brand', mallNameSnapshot: 'Real Mall',
        status: 0, projectNature: 1, projectCategory: 0, openingDate: '2026-04-18',
        initialArea: 12, measuredArea: null, counterType: 3, responsibleDesignerId: null,
      })
      if (path === '/api/projects/p1/timeline') return response({}, 403)
      throw new Error(`Unexpected request: ${path}`)
    })
    const script = readFileSync('public/stitch/project-overview.js', 'utf8')
    new Function('document', 'fetch', 'window', script)(page, fetch, { location: { search: '?projectId=p1' } })
    await waitFor(() => expect(page.getElementById('project-timeline')?.textContent).toContain('Live timeline unavailable'))
    expect(page.getElementById('project-overview-header')?.textContent).toContain('S-001 · Real Brand – Real Mall')
    expect(page.getElementById('project-overview-header')?.textContent).toContain('Unassigned')
    expect(page.getElementById('project-key-facts')?.textContent).toContain('12 m² / —')
    expect(page.getElementById('project-timeline')?.textContent).toContain('examples only')
  })

  it('displays live timeline records separately from example rows', async () => {
    const page = documentFor('05-project-overview')
    const fetch = vi.fn(async (path: string) => {
      if (path === '/api/projects/p1') return response({
        projectNumber: 'S-001', brandNameSnapshot: 'Brand', mallNameSnapshot: 'Mall',
        status: 0, projectNature: 0, projectCategory: 0, responsibleDesignerId: 'd1',
      })
      if (path === '/api/projects/p1/timeline') return response({
        responsibleDesignerName: 'Real Designer',
        surveyStatus: 'InProgress', designStatus: 'NotStarted', productionStatus: 'NotStarted',
        surveyWorkOrders: [{ surveyNumber: 8, surveyType: 'FollowUpSurvey', status: 'InProgress', createdAt: '2026-01-01' }],
        drawingRevisions: [], productionOrders: [],
      })
      throw new Error(`Unexpected request: ${path}`)
    })
    const script = readFileSync('public/stitch/project-overview.js', 'utf8')
    new Function('document', 'fetch', 'window', script)(page, fetch, { location: { search: '?projectId=p1' } })
    await waitFor(() => expect(page.getElementById('project-timeline')?.textContent).toContain('#8 · FollowUpSurvey'))
    expect(page.getElementById('project-overview-header')?.textContent).toContain('Real Designer')
    expect(page.getElementById('project-timeline')?.textContent).toContain('Example preview below — not project records')
    expect(page.getElementById('project-operational-cards')?.textContent).toContain('Live: InProgress · 1 work order(s)')
  })
})
