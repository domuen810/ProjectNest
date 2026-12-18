import { afterEach, expect, it, vi } from 'vitest'
import { createStore, deleteSurveyWorkOrder, fetchSurveyWorkspace, RECORD_COUNTS_CHANGED_EVENT } from './api'

afterEach(() => vi.unstubAllGlobals())

it('sends the survey antiforgery token and accepts an empty delete response', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ requestToken: 'token' }) })
    .mockResolvedValueOnce({ ok: true, status: 204 })
  vi.stubGlobal('fetch', request)
  await deleteSurveyWorkOrder('order-1')
  expect(request).toHaveBeenLastCalledWith('/api/surveys/work-orders/order-1', {
    method: 'DELETE', headers: { RequestVerificationToken: 'token' },
  })
})

it('preserves the server-provided survey override capability', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ projects: [], workOrders: [], canOverrideResponsibleDesigner: true }),
  }))

  expect((await fetchSurveyWorkspace()).canOverrideResponsibleDesigner).toBe(true)
})

it('rejects a survey response without the override capability', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ projects: [], workOrders: [] }),
  }))

  await expect(fetchSurveyWorkspace()).rejects.toThrow('The surveys API returned an invalid response.')
})

it.each(['Current Designer', null])('accepts a survey project with designer name %s', async (name) => {
  const project = {
    id: 'project', projectNumber: 'PRJ-1', brandNameSnapshot: 'Brand', mallNameSnapshot: 'Mall',
    responsibleDesignerId: name ? 'designer' : null, responsibleDesignerName: name,
    openingDate: '2027-01-01', initialArea: null, measuredArea: null, floor: null, shopNumber: null,
    mallContactName: null, mallContactPosition: null, mallContactPhone: null, mallContactEmail: null,
    mallCity: 'City', mallAddress: 'Address', hasUnfinishedWorkOrder: false,
  }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ projects: [project], workOrders: [], canOverrideResponsibleDesigner: false }),
  }))

  expect((await fetchSurveyWorkspace()).projects[0].responsibleDesignerName).toBe(name)
})

it('notifies the sidebar after a successful creation, but not a failed one', async () => {
  const notify = vi.fn()
  window.addEventListener(RECORD_COUNTS_CHANGED_EVENT, notify)
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce({ ok: true })
    .mockResolvedValueOnce({ ok: false }))
  const request = { brandId: 'brand', mallId: 'mall', shopNumber: '1', storeType: 0 as const, status: 0 as const }

  await createStore(request)
  await createStore(request)
  expect(notify).toHaveBeenCalledTimes(1)
  window.removeEventListener(RECORD_COUNTS_CHANGED_EVENT, notify)
})
