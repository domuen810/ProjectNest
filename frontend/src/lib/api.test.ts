import { afterEach, expect, it, vi } from 'vitest'
import { createStore, deleteSurveyWorkOrder, fetchSurveyWorkspace, RECORD_COUNTS_CHANGED_EVENT, saveSurveySourceArchive } from './api'

afterEach(() => vi.unstubAllGlobals())

it('waits for the save location before requesting and writing the ZIP', async () => {
  const writable = new WritableStream()
  const createWritable = vi.fn().mockResolvedValue(writable)
  let confirm!: (file: { createWritable: typeof createWritable }) => void
  const showSaveFilePicker = vi.fn(() => new Promise<{ createWritable: typeof createWritable }>(resolve => { confirm = resolve }))
  const pipeTo = vi.fn().mockResolvedValue(undefined)
  const request = vi.fn().mockResolvedValue({ ok: true, body: { pipeTo } })
  vi.stubGlobal('fetch', request)

  const pending = saveSurveySourceArchive('/test.zip', 'SWO-001-visit-1-source-files.zip', { showSaveFilePicker } as unknown as Window)
  expect(showSaveFilePicker).toHaveBeenCalledWith(expect.objectContaining({ suggestedName: 'SWO-001-visit-1-source-files.zip' }))
  expect(request).not.toHaveBeenCalled()
  confirm({ createWritable })
  await pending
  expect(request).toHaveBeenCalledWith('/test.zip')
  expect(pipeTo).toHaveBeenCalledWith(writable)
})

it('does not request the ZIP when the save picker is cancelled', async () => {
  const request = vi.fn()
  const showSaveFilePicker = vi.fn().mockRejectedValue(new DOMException('Cancelled', 'AbortError'))
  vi.stubGlobal('fetch', request)
  await saveSurveySourceArchive('/test.zip', 'sources.zip', { showSaveFilePicker } as unknown as Window)
  expect(request).not.toHaveBeenCalled()
})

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
    json: async () => ({ projects: [], workOrders: [], canOverrideResponsibleDesigner: true, canDeleteWorkOrders: true }),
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
    mallCity: 'City', mallAddress: 'Address', hasUnfinishedWorkOrder: false, hasNonCancelledWorkOrder: false, canManageSurveys: true,
  }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ projects: [project], workOrders: [], canOverrideResponsibleDesigner: false, canDeleteWorkOrders: false }),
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
