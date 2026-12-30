import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CreateProductionOrderPage, ProductionOrderDetailPage, ProductionRegisterPage } from './ProductionPages'

const identity = vi.hoisted(() => ({
  user: { id: 'factory-user', permissions: ['production.manage-assigned'], systemRoleCodes: ['STAFF'], milestonePermissionCodes: ['production.order.create'] },
}))
vi.mock('../identity/IdentityContext', () => ({ useIdentity: () => identity }))

const project = {
  id: 'p1', projectNumber: 'AF-ODC-2026-003', brandNameSnapshot: 'Aster', mallNameSnapshot: 'Orchid',
  status: 0, hasFactoryAssignment: true, hasProductionOrder: false,
  approval: { drawingRevisionId: 'design', revisionNumber: '002' },
  currentDrawings: [{ id: 'new-drawing', stage: 'ProductionOrder', revisionNumber: '003', hasProductionFiles: true }],
}
const time = '2026-12-20T07:00:00Z'
const order = {
  id: 'order1', projectId: 'p1', projectNumber: project.projectNumber, brandName: 'Aster', mallName: 'Orchid',
  orderNumber: 'PO-123', scope: 'Front counter', status: 'Planned', createdByName: 'Avery', updatedByName: 'Avery',
  initialDrawingRevisionId: 'first-drawing', currentDrawingRevisionId: 'first-drawing',
  initialDrawingRevisionNumber: '001', currentDrawingRevisionNumber: '001',
  createdAt: time, updatedAt: time, drawingAdoptions: [],
  workshops: [
    { progressId: 'glass', workshopName: 'Glass', status: 'Blocked', reworkHistory: [] },
    { progressId: 'metal', workshopName: 'Metal', status: 'Completed', reworkHistory: [] },
  ],
}

function workspace(path: string) {
  render(<MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/production" element={<ProductionRegisterPage />} />
      <Route path="/production/new" element={<CreateProductionOrderPage />} />
      <Route path="/production/:orderId" element={<ProductionOrderDetailPage />} />
    </Routes>
  </MemoryRouter>)
}

function revisionResponse(id: string, hasDwg = true) {
  const initial = id === 'first-drawing'
  return Response.json({ id, projectId: 'p1', projectNumber: project.projectNumber, stage: 'ProductionOrder',
    revisionNumber: initial ? '001' : '003', isCurrent: !initial,
    files: [
      { id: initial ? 'first-file' : 'new-file', fileName: initial ? 'first.pdf' : 'current.pdf',
        role: 'Drawing', contentType: 'application/pdf', fileSize: 1024 },
      ...(hasDwg ? [{ id: id + '-dwg', fileName: initial ? 'first.dwg' : 'current.dwg',
        role: 'Drawing', contentType: 'application/octet-stream', fileSize: 2048 }] : []),
    ],
  })
}

beforeEach(() => {
  identity.user.milestonePermissionCodes = ['production.order.create']
  identity.user.systemRoleCodes = ['STAFF']
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('applies the workshop and status to the same workshop and opens the persisted order', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/production/orders') return Response.json([order])
    if (url === '/api/production/orders/order1') return Response.json(order)
    if (url.startsWith('/api/projects/register')) return Response.json([project])
    return revisionResponse('first-drawing')
  }))
  workspace('/production')
  await screen.findByRole('link', { name: 'PO-123' })
  expect(screen.getByRole('heading', { name: 'Production Orders' })).toBeTruthy()
  expect(screen.getByRole('status', { name: 'Production Orders count' }).textContent).toBe('1')
  expect(screen.getByRole('link', { name: 'Create Production Order' }).classList.contains('button-primary')).toBe(true)
  expect(screen.queryByRole('combobox', { name: 'Workshop' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
  fireEvent.change(screen.getByRole('combobox', { name: 'Workshop' }), { target: { value: 'Metal' } })
  fireEvent.change(screen.getByRole('combobox', { name: 'Workshop Status' }), { target: { value: 'Blocked' } })
  expect(screen.getByText('No orders match these filters')).toBeTruthy()
  expect(screen.getByRole('status', { name: 'Production Orders count' }).textContent).toBe('0')
  fireEvent.change(screen.getByRole('combobox', { name: 'Workshop Status' }), { target: { value: 'Completed' } })
  expect(screen.getByRole('button', { name: 'Remove Workshop Status filter Completed' })).toBeTruthy()
  fireEvent.click(screen.getByRole('link', { name: 'PO-123' }))
  expect(await screen.findByRole('heading', { name: 'PO-123' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: /All Production Orders|Return to Production Register/ })).toBeNull()
  expect(screen.getByRole('link', { name: 'Drawings' }).getAttribute('href')).toBe('/drawings?projectId=p1')
})

it('shows all workshops in progress or the next unstarted workshop in the production status', async () => {
  const painting = { progressId: 'paint', workshopName: 'Painting', status: 'InProgress', reworkHistory: [] }
  const electrical = { progressId: 'electrical', workshopName: 'Electrical', status: 'InProgress', reworkHistory: [] }
  const carpentry = { progressId: 'carpentry', workshopName: 'Carpentry', status: 'NotStarted', reworkHistory: [] }
  const activeOrder = {
    ...order, status: 'InProduction',
    workshops: [...order.workshops, painting, electrical, carpentry],
  }
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/production/orders') return Response.json([
      activeOrder, { ...activeOrder, id: 'order2', orderNumber: 'PO-124', workshops: [order.workshops[1]] },
      { ...activeOrder, id: 'order3', orderNumber: 'PO-125',
        workshops: [...order.workshops, { ...electrical, status: 'NotStarted' }, carpentry] },
      { ...activeOrder, id: 'order4', orderNumber: 'PO-126', status: 'Completed' },
    ])
    if (url === '/api/production/orders/order1') return Response.json(activeOrder)
    if (url.startsWith('/api/projects/register')) return Response.json([project])
    return revisionResponse('first-drawing')
  }))
  workspace('/production')

  const row = await screen.findByRole('row', { name: /PO-123/ })
  const status = within(row).getAllByRole('cell')[2]
  expect(within(status).getByText('Painting')).toBeTruthy()
  expect(within(status).getByText('Electrical')).toBeTruthy()
  expect(within(status).queryByText('Glass')).toBeNull()
  expect(within(status).queryByText('Metal')).toBeNull()
  expect(within(status).queryByText('Carpentry')).toBeNull()
  const idleRow = screen.getByRole('row', { name: /PO-124/ })
  expect(within(idleRow).getAllByRole('cell')[2].textContent).toBe('')
  const waitingRow = screen.getByRole('row', { name: /PO-125/ })
  expect(within(waitingRow).getAllByRole('cell')[2].textContent).toBe('Carpentry')
  const completedRow = screen.getByRole('row', { name: /PO-126/ })
  const completedStatus = within(completedRow).getAllByRole('cell')[2]
  expect(completedStatus.textContent).toBe('Completed')
  expect(within(completedStatus).getByText('Completed').classList.contains('workflow-badge--success')).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
  fireEvent.change(screen.getByRole('combobox', { name: 'Order Status' }), { target: { value: 'Painting' } })
  expect(screen.getByRole('row', { name: /PO-123/ })).toBeTruthy()
  fireEvent.click(within(row).getByRole('link', { name: 'PO-123' }))
  const heading = await screen.findByRole('heading', { name: 'PO-123' })
  expect(within(heading.parentElement!).getByText('Painting')).toBeTruthy()
  expect(within(heading.parentElement!).getByText('Electrical')).toBeTruthy()
})

it('creates an automatically numbered order with the selected project’s current production revision', async () => {
  const write = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/projects/register') return Response.json([project,
      { ...project, id: 'p2', projectNumber: 'Has order', hasProductionOrder: true },
      { ...project, id: 'p3', projectNumber: 'Awaiting approval', approval: null },
      { ...project, id: 'p4', projectNumber: 'Missing DWG',
        currentDrawings: [{ ...project.currentDrawings[0], hasProductionFiles: false }] }])
    if (url.startsWith('/api/projects/register?')) return Response.json([project])
    if (url.endsWith('/antiforgery')) return Response.json({ requestToken: 'token' })
    if (url === '/api/projects/p1/production') {
      write(JSON.parse(String(init?.body)))
      return Response.json({ id: order.id }, { status: 201 })
    }
    if (url === '/api/production/orders/order1') return Response.json({ ...order, orderNumber: 'PO-AF-ODC-2026-003' })
    return revisionResponse('first-drawing')
  }))
  workspace('/production/new')
  const picker = await screen.findByRole('combobox', { name: 'Project' })
  expect(within(picker).getAllByRole('option')).toHaveLength(2)
  fireEvent.change(picker, { target: { value: 'p1' } })
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  fireEvent.change(await screen.findByRole('textbox', { name: 'Scope' }), { target: { value: 'Front counter' } })
  expect(screen.queryByRole('textbox', { name: 'Order Number' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Create Production Order' }))
  expect(await screen.findByRole('heading', { name: 'PO-AF-ODC-2026-003' })).toBeTruthy()
  expect(write).toHaveBeenCalledWith({ scope: 'Front counter', revisionId: 'new-drawing' })
})

it('adopts the current project drawing and only displays the updated drawing', async () => {
  const write = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/production/orders/order1') return Response.json(write.mock.calls.length ? {
      ...order, currentDrawingRevisionId: 'new-drawing', currentDrawingRevisionNumber: '003',
      drawingAdoptions: [{ id: 'adoption', previousRevisionId: 'first-drawing', previousRevisionNumber: '001',
        adoptedRevisionId: 'new-drawing', adoptedRevisionNumber: '003', adoptedByName: 'Factory Staff', adoptedAt: time }],
    } : order)
    if (url.startsWith('/api/projects/register')) return Response.json([project])
    if (url.endsWith('/antiforgery')) return Response.json({ requestToken: 'token' })
    if (url === '/api/projects/p1/production/order1') {
      write(JSON.parse(String(init?.body)))
      return Response.json({ id: order.id })
    }
    return revisionResponse(url.split('/').at(-1) ?? '')
  }))
  workspace('/production/order1')
  await screen.findByRole('heading', { name: 'PO-123' })
  const actions = screen.getByText('Actions', { selector: 'summary' }).closest('details')!
  fireEvent.mouseEnter(actions)
  expect(actions.open).toBe(true)
  fireEvent.mouseLeave(actions)
  expect(actions.open).toBe(false)
  fireEvent.mouseEnter(actions)
  const open = screen.getByRole('button', { name: 'Adopt Current Project Drawing' })
  const dialog = screen.getByText('Adopt revision 003?').closest('dialog')!
  dialog.showModal = () => { dialog.open = true }
  dialog.close = () => { dialog.open = false }
  fireEvent.click(open)
  fireEvent.click(within(dialog).getByRole('button', { name: 'Adopt Revision' }))
  expect(await screen.findByRole('link', { name: 'Download current.pdf' })).toBeTruthy()
  expect(screen.queryByText('Order History', { selector: 'summary' })).toBeNull()
  expect(write).toHaveBeenCalledWith({ action: 'adopt', revisionId: 'new-drawing', updatedAt: time })
  expect(screen.queryByRole('link', { name: 'Download first.pdf' })).toBeNull()
  expect(screen.getByRole('link', { name: 'Download current.pdf' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Download current.dwg' }).getAttribute('href'))
    .toBe('/api/drawings/new-drawing/files/new-drawing-dwg/download')
})

it('shows a legacy drawing with a missing DWG and prevents adopting an incomplete revision', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/production/orders/order1') return Response.json(order)
    if (url.startsWith('/api/projects/register')) return Response.json([{
      ...project, currentDrawings: [{ ...project.currentDrawings[0], hasProductionFiles: false }],
    }])
    return revisionResponse('first-drawing', false)
  }))
  workspace('/production/order1')

  expect(await screen.findByText('Missing DWG drawing file.')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Preview first.pdf' })).toBeTruthy()
  expect(screen.getByText(/requires both a PDF and a DWG file before it can be adopted/)).toBeTruthy()
  expect(screen.queryByText('Adopt Current Project Drawing')).toBeNull()
})

it('shows the project’s pending prerequisites and hides creation from staff without the grant', async () => {
  identity.user.milestonePermissionCodes = []
  vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(url.startsWith('/api/projects/register')
    ? [{ ...project, approval: null, currentDrawings: [] }] : [])))
  workspace('/production?projectId=p1')
  expect(await screen.findByRole('heading', { name: 'No Production Order' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Approve the current Initial Design' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Add a production drawing' })).toBeTruthy()
  await waitFor(() => expect(screen.queryByRole('link', { name: 'Create Production Order' })).toBeNull())
})

it('completes workshops directly in the row and records rework inline', async () => {
  identity.user.milestonePermissionCodes = [
    'production.workshop.progress', 'production.preassembly.inspect',
    'production.quality.final.inspect', 'production.final.approve',
  ]
  const write = vi.fn()
  const uploadRework = vi.fn()
  let workshopStatus = 'InProgress'
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/antiforgery')) return Response.json({ requestToken: 'token' })
    if (url === '/api/projects/p1/production/order1/workshops/prep/rework') {
      uploadRework(init?.body)
      workshopStatus = 'InProgress'
      return Response.json({ id: order.id })
    }
    if (url === '/api/projects/p1/production/order1') {
      const payload = JSON.parse(String(init?.body))
      write(payload)
      workshopStatus = payload.action === 'finish' ? 'Completed' : 'InProgress'
      return Response.json({ id: order.id })
    }
    if (url === '/api/production/orders/order1') return Response.json({
      ...order, status: 'InProduction',
      workshops: [
        { ...order.workshops[1], status: 'InProgress', responsibleUserId: 'someone-else',
          reworkHistory: [{ id: 'metal-rework', reason: 'DrawingChange', note: 'Replace metal panel',
            recordedAt: time, recordedByName: 'Metal Owner' }] },
        { progressId: 'prep', workshopName: 'Carpentry', status: workshopStatus, responsibleUserId: 'factory-user',
          reworkHistory: uploadRework.mock.calls.length ? [{ id: 'carpentry-rework',
            reason: 'QualityIssue', note: 'Square the edge', recordedAt: time, recordedByName: 'Factory User',
            photos: [{ id: 'rework-photo', fileName: 'edge.png', contentType: 'image/png', fileSize: 1024 }] }] : [] },
        { progressId: 'pack', workshopName: 'Packing & Shipping', status: 'NotStarted', responsibleUserId: 'factory-user', reworkHistory: [] },
      ],
      readiness: { preassemblyReady: workshopStatus === 'Completed', preassemblyPassed: false, canApproveFinal: false },
    })
    if (url.startsWith('/api/projects/register')) return Response.json([{ ...project, hasQualityControlAssignment: true }])
    return revisionResponse('first-drawing')
  }))
  workspace('/production/order1')

  const carpenter = await screen.findByRole('row', { name: /^Carpentry/ })
  expect(within(screen.getByRole('row', { name: /^Metal/ })).queryByRole('button', { name: 'Mark Completed' })).toBeNull()
  expect(within(screen.getByRole('row', { name: /^Pre-assembly Inspection/ })).queryByRole('button')).toBeNull()
  const milestones = screen.getByRole('region', { name: 'Production Milestones' })
  const milestoneHeaders = within(milestones).getAllByRole('rowheader')
  expect(milestoneHeaders.map(row => row.textContent)).toEqual([
    'Pre-assembly Inspection', 'Assembly Quality Inspection', 'Packing & Shipping', 'Production completed',
  ])
  expect(within(screen.getByRole('row', { name: /^Assembly Quality Inspection/ })).getByRole('button', { name: 'Record' })).toBeTruthy()
  expect(within(screen.getByRole('row', { name: /^Production completed/ })).queryByRole('button')).toBeNull()
  expect(within(screen.getByRole('region', { name: 'Workshop Progress' })).queryByText('Packing & Shipping')).toBeNull()
  const packing = within(milestoneHeaders[2].closest('tr')!)
  const packingAction = packing.getByRole('button', { name: 'Mark Completed' }) as HTMLButtonElement
  expect(packing.getAllByRole('button')).toEqual([packingAction])
  expect(packingAction.disabled).toBe(true)

  fireEvent.click(within(carpenter).getByRole('button', { name: 'Mark Completed' }))
  expect(await within(carpenter).findByText('Completed')).toBeTruthy()
  expect(write).toHaveBeenCalledTimes(1)
  expect(write).toHaveBeenLastCalledWith(expect.objectContaining({ action: 'finish', progressId: 'prep', updatedAt: time }))
  expect(within(carpenter).queryByRole('button', { name: 'Confirm Completion' })).toBeNull()
  expect(within(screen.getByRole('row', { name: /^Pre-assembly Inspection/ })).getByRole('button', { name: 'Record' })).toBeTruthy()

  fireEvent.click(within(carpenter).getByRole('button', { name: 'Record Rework' }))
  const rework = screen.getByRole('form', { name: 'Record Carpentry Rework' })
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.change(within(rework).getByRole('combobox', { name: 'Reason' }), { target: { value: 'QualityIssue' } })
  fireEvent.change(within(rework).getByLabelText('Rework Photos'), {
    target: { files: [new File(['edge photo'], 'edge.png', { type: 'image/png' })] },
  })
  fireEvent.change(within(rework).getByRole('textbox', { name: 'Notes' }), { target: { value: 'Square the edge' } })
  fireEvent.click(within(rework).getByRole('button', { name: 'Save Rework' }))
  expect(await within(carpenter).findByText('In Progress')).toBeTruthy()
  expect(write).toHaveBeenCalledTimes(1)
  const uploaded = uploadRework.mock.lastCall?.[0] as FormData
  expect(uploaded.get('reason')).toBe('QualityIssue')
  expect(uploaded.get('note')).toBe('Square the edge')
  expect((uploaded.get('photos') as File).name).toBe('edge.png')
  const carpentryHistory = screen.getByRole('region', { name: 'Carpentry Rework History' })
  const entry = within(carpentryHistory).getByText('Quality Issue').closest('details')!
  expect(entry.open).toBe(false)
  fireEvent.click(entry.querySelector('summary')!)
  expect(entry.open).toBe(true)
  expect(within(carpentryHistory).getByText('Square the edge')).toBeTruthy()
  expect(within(carpentryHistory).queryByText('Replace metal panel')).toBeNull()
  expect(entry.querySelector('img')?.getAttribute('src')).toBe('/api/production/orders/order1/workshops/prep/photos/rework-photo/preview')
  expect(within(carpentryHistory).getByRole('button', { name: 'Preview edge.png' })).toBeTruthy()
  expect(within(screen.getByRole('region', { name: 'Progress Photos' })).queryByRole('button', { name: 'Preview edge.png' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Metal' }))
  const metalHistory = screen.getByRole('region', { name: 'Metal Rework History' })
  fireEvent.click(within(metalHistory).getByText('Drawing Change').closest('summary')!)
  expect(within(metalHistory).getByText('Replace metal panel')).toBeTruthy()
  expect(screen.queryByText('Order History', { selector: 'summary' })).toBeNull()
})

it('marks unassigned packing and shipping completed in one click', async () => {
  identity.user.milestonePermissionCodes = ['production.workshop.progress']
  const write = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/production/orders/order1') return Response.json({
      ...order, status: 'InProduction',
      readiness: { preassemblyPassed: true, canApproveFinal: Boolean(write.mock.calls.length), finalQualityCompleted: true },
      workshops: [{
        progressId: 'pack', workshopName: 'Packing & Shipping', responsibleUserId: null, status: write.mock.calls.length ? 'Completed' : 'NotStarted',
        reworkHistory: [], history: write.mock.calls.length ? [{ newStatus: 'Completed', changedAt: time, changedBy: 'Factory User' }] : [],
      }],
    })
    if (url.endsWith('/antiforgery')) return Response.json({ requestToken: 'token' })
    if (url === '/api/projects/p1/production/order1') {
      write(JSON.parse(String(init?.body)))
      return Response.json({ id: order.id })
    }
    if (url.startsWith('/api/projects/register')) return Response.json([project])
    return revisionResponse('first-drawing')
  }))
  workspace('/production/order1')

  const packing = within(await screen.findByRole('row', { name: /^Packing & Shipping/ }))
  const markCompleted = packing.getByRole('button', { name: 'Mark Completed' })
  expect(packing.getAllByRole('button')).toEqual([markCompleted])
  fireEvent.click(markCompleted)
  expect(await packing.findByText('Completed')).toBeTruthy()
  expect(packing.getByText(/Factory User/)).toBeTruthy()
  expect(packing.queryByRole('button')).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(write.mock.calls).toEqual([[{ action: 'complete-packing', updatedAt: time }]])
})

it('keeps workshop details expanded after saving a schedule and exposes the uploaded photo', async () => {
  identity.user.milestonePermissionCodes = ['production.workshop.progress']
  const saveSchedule = vi.fn()
  const uploadPhoto = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/production/orders/order1') return Response.json({
      ...order, status: 'InProduction',
      workshops: [{ progressId: 'carpentry', workshopName: 'Carpentry', status: 'InProgress',
        responsibleUserId: 'factory-user', reworkHistory: [], actualStartedAt: time,
        expectedCompletionDate: saveSchedule.mock.lastCall?.[0].expectedCompletionDate ?? null,
        photos: uploadPhoto.mock.calls.length ? [{ id: 'photo1', fileName: 'frame.png', contentType: 'image/png',
          fileSize: 100, uploadedAt: time, uploadedBy: 'Photo Uploader' }] : [],
      }],
    })
    if (url.startsWith('/api/projects/register')) return Response.json([project])
    if (url.endsWith('/antiforgery')) return Response.json({ requestToken: 'token' })
    if (url === '/api/projects/p1/production/order1/workshops/carpentry/photos') {
      uploadPhoto((init?.body as FormData).get('file'))
      return Response.json({ id: 'photo1' })
    }
    if (url === '/api/projects/p1/production/order1') {
      saveSchedule(JSON.parse(String(init?.body)))
      return Response.json({ id: 'order1' })
    }
    return revisionResponse('first-drawing')
  }))
  workspace('/production/order1')
  const workshop = await screen.findByRole('button', { name: 'Carpentry' })
  expect(workshop.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(workshop)
  expect(screen.queryByLabelText('Expected Completion')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Edit Schedule' }))
  fireEvent.change(screen.getByLabelText('Expected Completion'), { target: { value: '2027-01-10' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save Schedule' }))
  await waitFor(() => expect(saveSchedule).toHaveBeenCalledWith({
    action: 'schedule-workshop', progressId: 'carpentry', updatedAt: time,
    expectedCompletionDate: '2027-01-10', actualStartedAt: null,
  }))
  const upload = await screen.findByLabelText('Upload Progress Photo')
  fireEvent.change(upload, { target: { files: [new File(['photo'], 'frame.png', { type: 'image/png' })] } })
  const download = await screen.findByRole('link', { name: 'Download frame.png' })
  expect(download.getAttribute('href'))
    .toBe('/api/production/orders/order1/workshops/carpentry/photos/photo1/download')
  expect(download.textContent).toBe('download')
  const fileRow = within(download.parentElement!)
  expect(fileRow.getByRole('button', { name: 'Preview frame.png' })).toBeTruthy()
  expect(fileRow.getByText('1 KB')).toBeTruthy()
  expect(screen.queryByText('Photo Uploader', { exact: false })).toBeNull()
  expect(screen.getByRole('button', { name: 'Carpentry' }).getAttribute('aria-expanded')).toBe('true')
})

it('opens workshop details independently and supports expanding and collapsing all', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/production/orders/order1') return Response.json(order)
    if (url.startsWith('/api/projects/register')) return Response.json([project])
    return revisionResponse('first-drawing')
  }))
  workspace('/production/order1')

  const glass = await screen.findByRole('button', { name: 'Glass' })
  const metal = screen.getByRole('button', { name: 'Metal' })
  const painting = screen.getByRole('button', { name: 'Painting' })
  const toggleAll = screen.getByRole('button', { name: 'Expand All' })
  fireEvent.click(glass)
  fireEvent.click(metal)
  expect(glass.getAttribute('aria-expanded')).toBe('true')
  expect(metal.getAttribute('aria-expanded')).toBe('true')
  fireEvent.click(glass)
  expect(glass.getAttribute('aria-expanded')).toBe('false')
  expect(metal.getAttribute('aria-expanded')).toBe('true')

  fireEvent.click(toggleAll)
  for (const workshop of [glass, metal, painting]) expect(workshop.getAttribute('aria-expanded')).toBe('true')
  expect(screen.getByRole('button', { name: 'Collapse All' })).toBe(toggleAll)
  expect(screen.queryByRole('button', { name: 'Expand All' })).toBeNull()
  fireEvent.click(painting)
  expect(screen.getByRole('button', { name: 'Expand All' })).toBe(toggleAll)
  fireEvent.click(toggleAll)
  expect(screen.getByRole('button', { name: 'Collapse All' })).toBe(toggleAll)
  fireEvent.click(toggleAll)
  for (const workshop of [glass, metal, painting]) expect(workshop.getAttribute('aria-expanded')).toBe('false')
  expect(screen.getByRole('button', { name: 'Expand All' })).toBe(toggleAll)
})

it('reassigns a workshop inline from the project production page', async () => {
  identity.user.systemRoleCodes = ['ADMIN']
  const write = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/production/orders?projectId=p1') return Response.json([{
      ...order,
      workshops: [{
        ...order.workshops[0],
        responsibleUserId: write.mock.calls.length ? 'replacement' : 'factory-user',
        responsibleUserName: write.mock.calls.length ? 'New Owner' : 'Current Owner',
      }],
    }])
    if (url.startsWith('/api/projects/register')) return Response.json([project])
    if (url.endsWith('/assignees')) return Response.json([
      { id: 'factory-user', name: 'Current Owner' }, { id: 'replacement', name: 'New Owner' },
    ])
    if (url.endsWith('/antiforgery')) return Response.json({ requestToken: 'token' })
    if (url === '/api/projects/p1/production/order1') {
      write(JSON.parse(String(init?.body)))
      return Response.json({ id: order.id })
    }
    return revisionResponse('first-drawing')
  }))
  workspace('/production?projectId=p1')

  const glass = await screen.findByRole('row', { name: /^Glass/ })
  fireEvent.click(within(glass).getByRole('button', { name: 'Reassign' }))
  const assignment = await screen.findByRole('form', { name: 'Reassign Glass' })
  expect(screen.queryByRole('dialog')).toBeNull()
  const picker = within(assignment).getByRole('combobox', { name: 'Responsible User' })
  expect(within(picker).queryByRole('option', { name: 'Current Owner' })).toBeNull()
  fireEvent.change(picker, { target: { value: 'replacement' } })
  fireEvent.click(within(assignment).getByRole('button', { name: 'Save Assignment' }))
  expect(await within(glass).findByText('New Owner')).toBeTruthy()
  expect(write).toHaveBeenCalledWith(expect.objectContaining({
    action: 'assign-workshop', progressId: 'glass', assigneeId: 'replacement',
  }))
})
