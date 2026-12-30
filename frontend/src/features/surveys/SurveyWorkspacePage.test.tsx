/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { bindSurveyRegister } from './surveyRegister'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import StitchScreen from '../../components/StitchScreen'
import SurveyPreview from './SurveyPreview'
import SurveyWorkspacePage from './SurveyWorkspacePage'
import type { SurveyWorkspace, SurveyWorkspaceRecord } from '../../types'
import { formatDateTime } from '../../lib/format'

const mocks = vi.hoisted(() => ({
  fetchSurveyWorkspace: vi.fn(),
  fetchSurveyWorkOrder: vi.fn(),
  createSurveyWorkOrder: vi.fn(),
  updateSurveyWorkOrder: vi.fn(),
  createSurveyVisit: vi.fn(),
  updateSurveyVisit: vi.fn(),
  confirmSurveyVisit: vi.fn(),
  transitionSurvey: vi.fn(),
  uploadSurveyFile: vi.fn(),
  downloadSurveyFile: vi.fn(),
  deleteSurveyFile: vi.fn(),
  saveSurveySourceArchive: vi.fn(),
  identityUser: null as { id: string; jobPositionCode: string } | null,
}))

vi.mock('../../lib/api', () => ({
  ...mocks,
  fetchProject: async (id: string) => ({ id, projectNumber: "PRJ-001", status: 0 }),
  surveyFileDownloadUrl: (id: string) => '/api/surveys/files/' + id + '/download',
  getErrorMessage: (error: unknown) =>
    error instanceof Error ? error.message : 'Unexpected error',
}))

vi.mock('../identity/IdentityContext', () => ({
  useIdentity: () => ({ user: mocks.identityUser }),
}))

const workspace: SurveyWorkspace = {
  canOverrideResponsibleDesigner: false,
  canDeleteWorkOrders: true,
  projects: [
    {
      id: 'project-1',
      projectNumber: 'PRJ-001',
      brandNameSnapshot: 'Brand One',
      mallNameSnapshot: 'Mall One',
      responsibleDesignerId: null,
      responsibleDesignerName: null,
      openingDate: '2026-12-01',
      initialArea: 42,
      measuredArea: null,
      floor: 'Level 2',
      shopNumber: 'S-12',
      mallContactName: 'Morgan Mall',
      mallContactPosition: 'Leasing Manager',
      mallContactPhone: '555-0199',
      mallContactEmail: 'morgan@example.test',
      mallCity: 'Harbour City',
      mallAddress: '100 Example Road',
      hasUnfinishedWorkOrder: false,
      hasNonCancelledWorkOrder: false,
      canManageSurveys: true,
    },
    {
      id: 'project-2',
      projectNumber: 'PRJ-002',
      brandNameSnapshot: 'Brand Two',
      mallNameSnapshot: 'Mall Two',
      responsibleDesignerId: null,
      responsibleDesignerName: null,
      openingDate: '2027-01-15',
      initialArea: null,
      measuredArea: 50,
      floor: null,
      shopNumber: null,
      mallContactName: null,
      mallContactPosition: null,
      mallContactPhone: null,
      mallContactEmail: null,
      mallCity: 'North City',
      mallAddress: '200 Other Road',
      hasUnfinishedWorkOrder: false,
      hasNonCancelledWorkOrder: false,
      canManageSurveys: true,
    },
    {
      id: 'project-3',
      projectNumber: 'PRJ-003',
      brandNameSnapshot: 'Brand Three',
      mallNameSnapshot: 'Mall Three',
      responsibleDesignerId: null,
      responsibleDesignerName: null,
      openingDate: '2027-02-20',
      initialArea: null,
      measuredArea: null,
      floor: null,
      shopNumber: null,
      mallContactName: null,
      mallContactPosition: null,
      mallContactPhone: null,
      mallContactEmail: null,
      mallCity: 'West City',
      mallAddress: '300 Another Road',
      hasUnfinishedWorkOrder: false,
      hasNonCancelledWorkOrder: false,
      canManageSurveys: true,
    },
  ],
  workOrders: [],
}

const createdRecord: SurveyWorkspaceRecord = {
  projectId: 'project-1',
  projectNumber: 'PRJ-001',
  brandNameSnapshot: 'Brand One',
  mallNameSnapshot: 'Mall One',
  workOrder: {
    id: 'work-order-1',
    surveyNumber: 1,
    surveyType: 'InitialSurvey',
    status: 'Planned',
    plannedSurveyDate: null,
    createdAt: '2026-12-05T00:00:00Z',
    updatedAt: '2026-12-05T00:00:00Z',
    createdByName: 'Survey Manager',
    notes: null,
    finalSurveyReportFile: null,
    visits: [
      {
        id: 'visit-1',
        surveyType: 'InitialSurvey',
        status: 'Planned',
        plannedDate: '2026-12-10',
        actualVisitDate: null,
        createdAt: '2026-12-05T00:00:00Z',
        updatedAt: '2026-12-05T00:00:00Z',
        findings: null,
        noResultReason: null,
        notes: null,
        confirmedAt: null,
        confirmedByDesignerName: null,
        personnel: [{ name: 'Alex Surveyor', phone: '555-0110' }],
        files: [],
        visitReportFile: null,
      },
    ],
  },
}

describe('SurveyWorkspacePage', () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () { this.open = true }
    HTMLDialogElement.prototype.close = function (value) {
      this.returnValue = value ?? ''
      this.open = false
      this.dispatchEvent(new Event('close'))
    }
    mocks.fetchSurveyWorkspace.mockResolvedValue(workspace)
    mocks.createSurveyWorkOrder.mockResolvedValue(createdRecord)
    mocks.transitionSurvey.mockResolvedValue(createdRecord)
    mocks.identityUser = null
  })

  afterEach(() => {
    cleanup()
    sessionStorage.clear()
    vi.clearAllMocks()
    vi.unstubAllGlobals()
  })

  function loadSurveyFrame(title: string, name: string) {
    const frame = screen.getByTitle(title) as HTMLIFrameElement
    const doc = frame.contentDocument!
    const html = readFileSync(`public/stitch/screens/${name}.html`, 'utf8')
    doc.open()
    doc.write(html.slice(html.indexOf('<body'), html.indexOf('<script src="../preview-notice.js">')) + '</body>')
    doc.close()
    const proto = Object.getPrototypeOf(doc.createElement('dialog'))
    proto.showModal = function () { this.open = true }
    proto.close = function () { this.open = false }
    Object.defineProperty(doc, 'fonts', { value: { ready: Promise.resolve() } })
    fireEvent.load(frame)
    return doc
  }

  it('keeps the project scope when clearing survey filters and switching tabs', async () => {
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace, workOrders: [createdRecord, { ...createdRecord, projectId: 'project-2' }],
    })
    render(<MemoryRouter initialEntries={['/surveys?projectId=project-1']}>
      <Routes>
        <Route path="/surveys" element={<StitchScreen screen="06-surveys-register" title="Project register" />} />
        <Route path="/projects/:projectId" element={<StitchScreen screen="05-project-overview" title="Project" />} />
      </Routes>
    </MemoryRouter>)
    const doc = loadSurveyFrame('Project register', '06-surveys-register')
    await waitFor(() => expect(doc.querySelector('h1')?.textContent).toContain('PRJ-001'))
    expect(mocks.fetchSurveyWorkspace).toHaveBeenCalledWith({ projectId: 'project-1' })
    doc.getElementById('clear-all-filters')!.click()
    expect(doc.querySelectorAll('tbody tr')).toHaveLength(1)
    expect(doc.querySelector('#project-sections [aria-current]')?.textContent).toBe('Surveys')
    fireEvent.click(doc.querySelector('#project-sections .project-sections a')!)
    const overview = loadSurveyFrame('Project', '05-project-overview')
    expect(overview.querySelector('#project-sections [aria-current]')?.textContent).toBe('Overview')
    for (const section of ['Surveys', 'Drawings', 'Production']) {
      const href = section === 'Surveys'
        ? '/surveys/work-orders/preview?projectId=project-1'
        : '/' + section.toLowerCase() + '?projectId=project-1'
      expect(overview.querySelector(`#project-sections a[href="${href}"]`)?.textContent).toBe(section)
    }
  })

  it.each([
    ['Planned', 'work-order-1'],
    ['Completed', 'work-order-2'],
  ])('opens the current or latest survey from the project tab when the first order is %s', async (status, expected) => {
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      workOrders: [
        { ...createdRecord, projectId: 'project-2' },
        { ...createdRecord, workOrder: { ...createdRecord.workOrder, status } },
        { ...createdRecord, workOrder: { ...createdRecord.workOrder, id: 'work-order-2', surveyNumber: 2, status: 'Completed' } },
      ],
    })
    render(<MemoryRouter initialEntries={['/surveys/work-orders/preview?projectId=project-1']}>
      <Routes><Route path="/surveys/work-orders/:workOrderId" element={<SurveyPreview />} /></Routes>
    </MemoryRouter>)
    const tabs = await screen.findByRole('navigation', { name: 'Project sections' })
    expect(within(tabs).getByText('Surveys').getAttribute('href'))
      .toBe('/surveys/work-orders/preview?workOrderId=' + expected)
    expect(mocks.fetchSurveyWorkspace).toHaveBeenCalledWith({ projectId: 'project-1' }, expect.anything())
  })

  it('offers the project register for creation when no survey exists', async () => {
    render(<MemoryRouter initialEntries={['/surveys/work-orders/preview?projectId=project-1']}>
      <Routes>
        <Route path="/surveys/work-orders/:workOrderId" element={<SurveyPreview />} />
        <Route path="/surveys" element={<StitchScreen screen="06-surveys-register" title="Empty register" />} />
      </Routes>
    </MemoryRouter>)
    expect((await screen.findByTitle('Empty register')).getAttribute('src'))
      .toBe('/stitch/screens/06-surveys-register.html?projectId=project-1')
  })

  it('creates from the register dialog and retries only failed uploads before opening the saved preview', async () => {
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, personnelNames: ['Alex Surveyor'] })
    render(<MemoryRouter initialEntries={['/surveys']}>
      <Routes>
        <Route path="/surveys" element={<StitchScreen screen="06-surveys-register" title="Survey register" />} />
        <Route path="/surveys/work-orders/:workOrderId" element={<SurveyPreview />} />
      </Routes>
    </MemoryRouter>)
    const doc = loadSurveyFrame('Survey register', '06-surveys-register')
    const ui = within(doc.body)
    await waitFor(() => expect((doc.getElementById('create-survey') as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(doc.getElementById('create-survey')!)
    const editor = within(await ui.findByRole('dialog', { name: 'Create Survey Work Order' }))
    fireEvent.change(editor.getByLabelText('Project *'), { target: { value: 'project-1' } })
    expect(editor.getByText('Harbour City, 100 Example Road')).toBeTruthy()
    fireEvent.change(editor.getByLabelText('Survey Requirements'), { target: { value: 'Check ceiling' } })
    fireEvent.change(editor.getByLabelText('Visit Type *'), { target: { value: 'FollowUpSurvey' } })
    fireEvent.change(editor.getByLabelText('Planned Date *'), { target: { value: '2026-12-10' } })
    fireEvent.change(editor.getByLabelText('Survey Personnel *'), { target: { value: '0' } })
    expect((editor.getByLabelText('Person 1 name') as HTMLInputElement).value).toBe('Alex Surveyor')
    fireEvent.change(editor.getByLabelText('Person 1 phone'), { target: { value: '555-0110' } })
    const files = [new File(['abc'], 'brief.pdf'), new File(['abc'], 'floor.pdf')]
    fireEvent.change(editor.getByLabelText('Survey Pack File Category'), { target: { value: 'SurveyFormTemplate' } })
    fireEvent.change(editor.getByLabelText('Upload files or drag and drop'), { target: { files } })
    mocks.uploadSurveyFile.mockResolvedValueOnce(createdRecord).mockRejectedValueOnce(new Error('Upload interrupted')).mockResolvedValueOnce(createdRecord)
    fireEvent.click(editor.getByRole('button', { name: 'Create Work Order' }))
    await editor.findByText(/Upload interrupted/)
    expect(mocks.createSurveyWorkOrder).toHaveBeenCalledWith({
      projectId: 'project-1', surveyType: 'FollowUpSurvey', notes: 'Check ceiling', plannedSurveyDate: null,
      firstVisitPlannedDate: '2026-12-10', firstVisitPersonnel: [{ name: 'Alex Surveyor', phone: '555-0110' }],
    })
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, workOrders: [createdRecord] })
    fireEvent.click(editor.getByRole('button', { name: 'Retry upload' }))
    expect(await screen.findByText('Survey Work Order: SV001-PRJ-001')).toBeTruthy()
    expect(mocks.createSurveyWorkOrder).toHaveBeenCalledTimes(1)
    expect(mocks.uploadSurveyFile).toHaveBeenCalledTimes(3)
    expect(mocks.uploadSurveyFile).toHaveBeenLastCalledWith('/surveys/work-orders/work-order-1/visits/visit-1/files/SurveyFormTemplate', files[1])
  })

  it('lets read-only staff switch between survey work orders without exposing write controls', async () => {
    const completed = { ...createdRecord, workOrder: {
      ...createdRecord.workOrder, id: 'older-order', surveyNumber: 2, status: 'Completed',
    } }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace, canDeleteWorkOrders: false,
      projects: workspace.projects.map(project => ({ ...project, canManageSurveys: false })),
      workOrders: [createdRecord, completed],
    })
    render(<MemoryRouter initialEntries={['/surveys/work-orders/preview?workOrderId=work-order-1&edit=1']}>
      <Routes><Route path="/surveys/work-orders/:workOrderId" element={<SurveyPreview />} /></Routes>
    </MemoryRouter>)
    const history = await screen.findByLabelText('Work Order History')
    expect(screen.queryByRole('button', { name: 'Edit Work Order' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Create Visit/ })).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.change(history, { target: { value: 'older-order' } })
    expect(await screen.findByRole('heading', { name: 'Survey Work Order: SV002-PRJ-001' })).toBeTruthy()
  })

  it('edits requirements in preview and derives the work order type from the new visit', async () => {
    const first = createdRecord.workOrder.visits[0]
    const order = { ...createdRecord.workOrder, visits: [first] }
    const record = { ...createdRecord, workOrder: order }
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, canOverrideResponsibleDesigner: true, workOrders: [record] })
    mocks.updateSurveyWorkOrder.mockResolvedValue({ ...record, workOrder: { ...order, notes: 'New brief' } })
    mocks.createSurveyVisit.mockResolvedValue({ ...record, workOrder: { ...order, visits: [
      first, { ...first, status: 'Planned', id: 'visit-2', surveyType: 'ReMeasurement' },
    ] } })
    render(<MemoryRouter initialEntries={['/surveys/work-orders/preview?workOrderId=work-order-1']}>
      <Routes><Route path="/surveys/work-orders/:workOrderId" element={<SurveyPreview />} /></Routes>
    </MemoryRouter>)
    const doc = document
    const ui = within(doc.body)
    fireEvent.click(await ui.findByRole('button', { name: 'Work Order Actions' }))
    fireEvent.click(ui.getByRole('button', { name: 'Edit Work Order' }))
    const requirements = await ui.findByLabelText('Survey Requirements')
    expect(ui.getByText('Project Information')).toBeTruthy()
    expect(ui.getByText('Initial Survey', { selector: 'p' })).toBeTruthy()
    fireEvent.change(ui.getByLabelText('Planned Date *'), { target: { value: '2026-12-12' } })
    fireEvent.change(requirements, { target: { value: 'New brief' } })
    fireEvent.click(ui.getByRole('button', { name: 'Save' }))
    expect(await ui.findByText('New brief')).toBeTruthy()
    expect(mocks.updateSurveyWorkOrder).toHaveBeenCalledWith(order.id, {
      notes: 'New brief', plannedSurveyDate: null,
      firstVisit: { visitId: first.id, plannedDate: '2026-12-12', personnel: first.personnel },
    })
    expect(ui.queryByText(/Return to Surveys Register|Open Project →/)).toBeNull()
    const addVisit = ui.getByRole('button', { name: '+ Create Visit' })
    expect(addVisit.className).toContain('hover:bg-[#dc2626]')
    fireEvent.click(addVisit)
    expect(ui.queryByLabelText('Project *')).toBeNull()
    expect(ui.queryByLabelText('Search projects')).toBeNull()
    fireEvent.change(ui.getByLabelText('Visit Type *'), { target: { value: 'ReMeasurement' } })
    fireEvent.change(ui.getByLabelText('Planned Date *'), { target: { value: '2026-12-08' } })
    fireEvent.change(ui.getByLabelText('Survey Personnel *'), { target: { value: '0' } })
    fireEvent.click(ui.getByRole('button', { name: 'Create Visit' }))
    const workOrder = within(ui.getByRole('region', { name: 'Survey Work Order: SV001-PRJ-001' }))
    expect(await workOrder.findByText('Re-measurement')).toBeTruthy()
    expect(mocks.createSurveyVisit).toHaveBeenCalledWith(order.id, 'ReMeasurement', '2026-12-08', first.personnel)
    expect(ui.getByText('Visit 1 — Initial Survey')).toBeTruthy()
    expect(within(ui.getByRole('button', { name: /^Visit 2 — Re-measurement/, expanded: true })).getByText('Planned')).toBeTruthy()
    expect(ui.queryByText(/Findings|No Result Reason/)).toBeNull()
    const secondVisit = { ...first, status: 'Planned', id: 'visit-2', surveyType: 'ReMeasurement', notes: 'Check fitting' }
    mocks.updateSurveyVisit.mockResolvedValueOnce({
      ...record, workOrder: { ...order, visits: [first, secondVisit] },
    })
    expect(ui.queryByRole('textbox', { name: 'Notes' })).toBeNull()
    fireEvent.click(ui.getByRole('button', { name: 'Actions' }))
    fireEvent.click(ui.getByRole('button', { name: 'Edit Visit' }))
    const editVisit = within(ui.getByRole('dialog', { name: 'Edit Visit' }))
    fireEvent.change(editVisit.getByLabelText('Notes'), { target: { value: 'Check fitting' } })
    fireEvent.click(editVisit.getByRole('button', { name: 'Save' }))
    expect(await ui.findByText('Check fitting')).toBeTruthy()
    expect(mocks.updateSurveyVisit).toHaveBeenCalledWith(order.id, 'visit-2', {
      plannedDate: first.plannedDate, actualVisitDate: null, personnel: first.personnel, findings: null, notes: 'Check fitting',
    })
    expect((ui.getByRole('button', { name: '+ Create Visit' }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(ui.getByRole('button', { name: 'Actions' }))
    expect(ui.queryByRole('button', { name: 'Start Visit' })).toBeNull()
    expect((ui.getByRole('button', { name: 'Complete Visit' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(ui.getByText('Visit 1 — Initial Survey'))
    expect(ui.queryByRole('button', { name: 'Start Visit' })).toBeNull()
    fireEvent.click(ui.getByRole('button', { name: 'Actions' }))
    expect(ui.queryByRole('button', { name: 'Start Visit' })).toBeNull()
    expect(ui.queryByText('Check fitting')).toBeNull()
  })

  function renderVisitPreview() {
    render(<MemoryRouter initialEntries={['/surveys/work-orders/preview?workOrderId=work-order-1']}>
      <Routes><Route path="/surveys/work-orders/:workOrderId" element={<SurveyPreview />} /></Routes>
    </MemoryRouter>)
    return within(document.body)
  }

  it('opens the file picker from the upload category menu and uses the chosen category', async () => {
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, workOrders: [createdRecord] })
    mocks.uploadSurveyFile.mockResolvedValueOnce(createdRecord)
    const ui = renderVisitPreview()
    const upload = await ui.findByRole('button', { name: 'Upload to Visit Results' })
    const uploadPack = ui.getByRole('button', { name: 'Upload to Survey Pack' })
    fireEvent.click(uploadPack)
    const packMenu = within(ui.getByRole('group', { name: 'Survey Pack upload categories' }))
    expect(packMenu.getByRole('button', { name: 'Survey Form Templates' })).toBeTruthy()
    expect(packMenu.queryByRole('button', { name: 'Site Photos' })).toBeNull()
    const input = upload.ownerDocument.querySelector<HTMLInputElement>('input[type="file"][hidden]')!
    const openPicker = vi.spyOn(input, 'click')
    fireEvent.click(upload)
    expect(ui.queryByRole('combobox', { name: 'File category' })).toBeNull()
    expect(openPicker).not.toHaveBeenCalled()
    fireEvent.click(ui.getByRole('heading', { name: 'Visit Results' }))
    expect(ui.queryByRole('group', { name: 'Visit Results upload categories' })).toBeNull()
    fireEvent.click(upload)
    const menu = within(ui.getByRole('group', { name: 'Visit Results upload categories' }))
    expect(menu.getByRole('button', { name: 'Completed Survey Forms' })).toBeTruthy()
    expect(menu.getByRole('button', { name: 'Visit Report' })).toBeTruthy()
    expect(menu.queryByRole('button', { name: 'Survey Form Templates' })).toBeNull()
    fireEvent.click(menu.getByRole('button', { name: 'Site Photos' }))
    expect(openPicker).toHaveBeenCalledOnce()
    expect(ui.queryByRole('group', { name: 'Visit Results upload categories' })).toBeNull()
    const image = new File(['photo'], 'photo.jpg', { type: 'image/jpeg' })
    fireEvent.change(input, { target: { files: [image] } })
    expect(mocks.uploadSurveyFile).toHaveBeenCalledWith('/surveys/work-orders/work-order-1/visits/visit-1/files/SitePhoto', image)
    await waitFor(() => expect(upload).toHaveProperty('disabled', false))
  })

  it('selects files from a single category before downloading', async () => {
    const file = {
      id: 'sketch', originalFileName: 'sketch.pdf', contentType: 'application/pdf',
      fileSize: 1200, uploadedAt: '2026-12-10T00:00:00Z',
    }
    const visit = { ...createdRecord.workOrder.visits[0], files: [
      { category: 'MeasurementSketch', file },
      { category: 'MeasurementSketch', file: { ...file, id: 'floor', originalFileName: 'floor.pdf' } },
      { category: 'SitePhoto', file: { ...file, id: 'photo', originalFileName: 'shop.jpg' } },
      { category: 'SurveyFormTemplate', file: { ...file, id: 'template', originalFileName: 'blank.pdf' } },
      { category: 'SurveyForm', file: { ...file, id: 'legacy', originalFileName: 'existing.pdf' } },
      { category: 'CompletedSurveyForm', file: { ...file, id: 'completed', originalFileName: 'measured.pdf' } },
    ], visitReportFile: { ...file, id: 'report', originalFileName: 'visit-report.pdf' } }
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, workOrders: [
      { ...createdRecord, workOrder: { ...createdRecord.workOrder, visits: [visit] } },
    ] })
    const ui = renderVisitPreview()
    const archivePath = '/api/surveys/work-orders/work-order-1/visits/visit-1/source-files/download'
    const all = await ui.findByRole('button', { name: 'Download all from Visit Results' })
    const pack = within(ui.getByRole('region', { name: 'Survey Pack' }))
    const results = within(ui.getByRole('region', { name: 'Visit Results' }))
    const templates = within(pack.getByRole('region', { name: 'Survey Form Templates' }))
    expect(templates.getByText('blank.pdf')).toBeTruthy()
    expect(templates.getByText('existing.pdf')).toBeTruthy()
    expect(pack.queryByText('measured.pdf')).toBeNull()
    expect(results.getByText('measured.pdf')).toBeTruthy()
    expect(results.getByText('visit-report.pdf')).toBeTruthy()
    expect(results.queryByText('blank.pdf')).toBeNull()
    const sketches = within(ui.getByRole('region', { name: 'Measurement Sketches' }))
    expect(ui.queryByRole('button', { name: 'Download sketch.pdf' })).toBeNull()
    const category = sketches.getByRole<HTMLButtonElement>('button', { name: 'Download category: Measurement Sketches' })
    expect(category.disabled).toBe(false)
    expect(ui.queryByRole('checkbox')).toBeNull()
    fireEvent.click(category)
    expect(sketches.getByRole<HTMLButtonElement>('button', { name: 'Download selected files' }).disabled).toBe(true)
    expect(ui.queryByRole('checkbox', { name: 'shop.jpg' })).toBeNull()
    fireEvent.click(sketches.getByRole('checkbox', { name: 'sketch.pdf' }))
    expect(sketches.queryByRole('button', { name: 'Cancel' })).toBeNull()
    fireEvent.click(ui.getByRole('heading', { name: 'Visit Results' }))
    expect(ui.queryByRole('checkbox')).toBeNull()
    expect(mocks.downloadSurveyFile).not.toHaveBeenCalled()

    fireEvent.click(category)
    fireEvent.click(sketches.getByRole('checkbox', { name: 'sketch.pdf' }))
    fireEvent.click(sketches.getByRole('button', { name: 'Download selected files' }))
    expect(mocks.downloadSurveyFile).toHaveBeenCalledWith(file.id, file.originalFileName)
    expect(ui.queryByRole('checkbox')).toBeNull()
    expect(ui.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(category.disabled).toBe(false))

    const doc = all.ownerDocument
    fireEvent.click(all)
    expect(mocks.saveSurveySourceArchive).toHaveBeenCalledWith(archivePath + '?section=VisitResults', 'SV001-visit-1-visit-results.zip', doc.defaultView)
    await waitFor(() => expect(category.disabled).toBe(false))
    fireEvent.click(pack.getByRole('button', { name: 'Download all from Survey Pack' }))
    expect(mocks.saveSurveySourceArchive).toHaveBeenLastCalledWith(archivePath + '?section=SurveyPack', 'SV001-visit-1-survey-pack.zip', doc.defaultView)
    await waitFor(() => expect(category.disabled).toBe(false))

    const captured = vi.fn()
    doc.addEventListener('click', event => {
      const link = event.target as HTMLAnchorElement
      if (link.matches('a[download]')) {
        event.preventDefault()
        captured(link.getAttribute('href'))
      }
    })
    fireEvent.click(category)
    fireEvent.click(sketches.getByRole('checkbox', { name: 'sketch.pdf' }))
    fireEvent.click(sketches.getByRole('checkbox', { name: 'floor.pdf' }))
    fireEvent.click(sketches.getByRole('button', { name: 'Download selected files' }))
    expect(captured).toHaveBeenCalledWith(archivePath + '?category=MeasurementSketch&fileIds=sketch&fileIds=floor')
  })

  it('previews an image from its filename without changing the download selection', async () => {
    const photo = { id: 'photo', originalFileName: 'shop.jpg', contentType: 'image/jpeg',
      fileSize: 1200, uploadedAt: '2026-12-10T00:00:00Z' }
    const visit = { ...createdRecord.workOrder.visits[0], files: [{ category: 'SitePhoto', file: photo }] }
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, workOrders: [
      { ...createdRecord, workOrder: { ...createdRecord.workOrder, visits: [visit] } },
    ] })
    const request = vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['image']) })
    const createObjectURL = vi.fn().mockReturnValue('blob:preview')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('fetch', request)
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = createObjectURL
      static revokeObjectURL = revokeObjectURL
    })

    const ui = renderVisitPreview()
    fireEvent.click(await ui.findByRole('button', { name: 'Download category: Site Photos' }))
    const checkbox = ui.getByRole<HTMLInputElement>('checkbox', { name: photo.originalFileName })
    fireEvent.click(checkbox)
    fireEvent.click(ui.getByRole('button', { name: 'Preview shop.jpg' }))
    const photoDialog = within(await ui.findByRole('dialog', { name: photo.originalFileName }))
    expect((await photoDialog.findByRole('img', { name: photo.originalFileName })).getAttribute('src')).toBe('blob:preview')
    expect(request).toHaveBeenCalledWith('/api/surveys/files/photo/download', { signal: expect.any(AbortSignal) })
    expect(checkbox.checked).toBe(true)
    expect(mocks.downloadSurveyFile).not.toHaveBeenCalled()
    fireEvent.click(photoDialog.getByRole('button', { name: 'Close image preview' }))
    expect(ui.queryByRole('dialog')).toBeNull()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview')
  })

  it('removes an uploaded visit file after the manager confirms deletion', async () => {
    const visit = createdRecord.workOrder.visits[0]
    const file = {
      id: 'template', originalFileName: 'blank.pdf', contentType: 'application/pdf',
      fileSize: 1200, uploadedAt: '2026-12-10T00:00:00Z',
    }
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, workOrders: [{
      ...createdRecord, workOrder: { ...createdRecord.workOrder, visits: [{
        ...visit, files: [{ category: 'SurveyFormTemplate', file }],
      }] },
    }] })
    mocks.deleteSurveyFile.mockResolvedValueOnce(createdRecord)
    const ui = renderVisitPreview()
    const remove = await ui.findByRole('button', { name: 'Delete blank.pdf' })
    expect(remove.className).toContain('survey-file-remove')
    fireEvent.click(remove)
    const prompt = ui.getByRole<HTMLDialogElement>('dialog', { name: 'Delete file?' })
    expect(mocks.deleteSurveyFile).not.toHaveBeenCalled()
    prompt.close = value => {
      prompt.returnValue = value ?? ''
      prompt.open = false
      prompt.dispatchEvent(new Event('close'))
    }
    fireEvent.click(within(prompt).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(ui.queryByText('blank.pdf')).toBeNull())
    expect(mocks.deleteSurveyFile).toHaveBeenCalledWith(createdRecord.workOrder.id, file.id, visit.id)
  })

  it('omits the file removal control for a read-only user', async () => {
    const visit = createdRecord.workOrder.visits[0]
    const file = {
      id: 'template', originalFileName: 'blank.pdf', contentType: 'application/pdf',
      fileSize: 1200, uploadedAt: '2026-12-10T00:00:00Z',
    }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      projects: workspace.projects.map(project => ({ ...project, canManageSurveys: false })),
      workOrders: [{ ...createdRecord, workOrder: { ...createdRecord.workOrder, visits: [{
        ...visit, files: [{ category: 'SurveyFormTemplate', file }],
      }] } }],
    })
    const ui = renderVisitPreview()
    expect(await ui.findByText('blank.pdf')).toBeTruthy()
    expect(ui.queryByRole('button', { name: 'Delete blank.pdf' })).toBeNull()
  })

  it('offers final report upload, replacement and download through icon controls', async () => {
    const order = {
      ...createdRecord.workOrder, status: 'InProgress', notes: 'Verify the store footprint',
      visits: createdRecord.workOrder.visits.map(visit => ({ ...visit, status: 'Completed' })),
    }
    const record = { ...createdRecord, workOrder: order }
    const finalReport = {
      id: 'final-report', originalFileName: 'Final measurements.pdf',
      contentType: 'application/pdf', fileSize: 1200, uploadedAt: '2026-12-10T00:00:00Z',
    }
    const replacement = { ...finalReport, id: 'revised-report', originalFileName: 'Revised measurements.pdf' }
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, canOverrideResponsibleDesigner: true, workOrders: [record] })
    mocks.uploadSurveyFile
      .mockResolvedValueOnce({ ...record, workOrder: { ...order, finalSurveyReportFile: finalReport } })
      .mockResolvedValueOnce({ ...record, workOrder: { ...order, finalSurveyReportFile: replacement } })
    const ui = renderVisitPreview()
    const panel = within(await ui.findByRole('region', { name: 'Survey Work Order: SV001-PRJ-001' }))
    expect(panel.queryByText('PRJ-001')).toBeNull()
    expect(panel.queryByText('Brand One · Mall One')).toBeNull()
    expect(panel.getByText('In Progress')).toBeTruthy()
    expect(panel.getByText('Responsible Designer')).toBeTruthy()
    expect(panel.getByText('Verify the store footprint')).toBeTruthy()
    expect(panel.getByText('1 of 1')).toBeTruthy()
    expect(panel.getByRole('heading', { name: 'Final Survey Report' })).toBeTruthy()
    expect(panel.getByLabelText('Upload Final Report')).toBeTruthy()
    expect(panel.queryByRole('button', { name: 'Download Final Report' })).toBeNull()
    const trigger = panel.getByRole('button', { name: 'Work Order Actions' })
    expect(panel.queryByRole('button', { name: 'Complete Work Order' })).toBeNull()
    fireEvent.click(trigger)
    const actions = within(panel.getByRole('group', { name: 'Work order actions' })).getAllByRole<HTMLButtonElement>('button')
    expect(actions.map(button => button.textContent?.trim())).toEqual([
      'Pause Work Order', 'Cancel Work Order', 'Complete Work Order',
    ])
    expect(new Set(actions.map(button => button.className)).size).toBe(1)
    expect(actions[2].disabled).toBe(true)
    expect(panel.getByText('To complete the work order, upload the final report.')).toBeTruthy()

    const file = new File(['measurements'], finalReport.originalFileName, { type: finalReport.contentType })
    fireEvent.change(panel.getByLabelText('Upload Final Report'), { target: { files: [file] } })
    expect((await panel.findByText(finalReport.originalFileName)).closest('.workspace-file-name')).toBeTruthy()
    expect(mocks.uploadSurveyFile).toHaveBeenCalledWith('/surveys/work-orders/work-order-1/final-report', file)
    expect(panel.getByLabelText('Replace Final Report')).toBeTruthy()
    expect(panel.queryByText(/^To complete the work order/)).toBeNull()
    if (trigger.getAttribute('aria-expanded') !== 'true') fireEvent.click(trigger)
    expect(actions[2].disabled).toBe(false)
    const revisedFile = new File(['revised'], replacement.originalFileName, { type: replacement.contentType })
    fireEvent.change(panel.getByLabelText('Replace Final Report'), { target: { files: [revisedFile] } })
    expect(await panel.findByText(replacement.originalFileName)).toBeTruthy()
    expect(panel.queryByText(finalReport.originalFileName)).toBeNull()
    expect(mocks.uploadSurveyFile).toHaveBeenLastCalledWith('/surveys/work-orders/work-order-1/final-report', revisedFile)
    fireEvent.click(panel.getByRole('button', { name: 'Download Final Report' }))
    expect(mocks.downloadSurveyFile).toHaveBeenCalledWith(replacement.id, replacement.originalFileName)
  })

  it('expands each visit detail directly under its own summary', async () => {
    const first = createdRecord.workOrder.visits[0]
    const visits = [
      first,
      { ...first, id: 'visit-2', surveyType: 'ReMeasurement' },
      { ...first, id: 'visit-3', surveyType: 'FollowUpSurvey' },
    ]
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      workOrders: [{ ...createdRecord, workOrder: { ...createdRecord.workOrder, visits } }],
    })
    const ui = renderVisitPreview()
    const summaries = [
      await ui.findByRole('button', { name: /^Visit 1 — Initial Survey/ }),
      ui.getByRole('button', { name: /^Visit 2 — Re-measurement/ }),
      ui.getByRole('button', { name: /^Visit 3 — Follow-up Survey/ }),
    ]
    for (const [index, summary] of summaries.entries()) {
      if (index > 0) fireEvent.click(summary)
      const detail = ui.getByText('Notes')
      expect(summary.nextElementSibling?.contains(detail)).toBe(true)
      expect(summary.nextElementSibling?.id).toBe(summary.getAttribute('aria-controls'))
      expect(within(summary).queryByText(/^Planned:/)).toBeNull()
      expect(within(summary).queryByText('Alex Surveyor')).toBeNull()
      expect(within(summary).queryByText(/^Report:/)).toBeNull()
      for (const other of summaries.filter(item => item !== summary)) {
        expect(within(other).getByText(/^Planned:/)).toBeTruthy()
        expect(within(other).getByText('Alex Surveyor')).toBeTruthy()
        expect(within(other).getByText(/^Report:/)).toBeTruthy()
      }
      expect(summaries.map(item => item.getAttribute('aria-expanded')))
        .toEqual(summaries.map(item => String(item === summary)))
    }
    fireEvent.click(summaries[2])
    expect(ui.queryByText('Notes')).toBeNull()
    expect(within(summaries[2]).getByText(/^Planned:/)).toBeTruthy()
  })

  it('shows visit and mall details, expands on hover and confirms each action before changing the visit', async () => {
    const visit = { ...createdRecord.workOrder.visits[0], actualVisitDate: '2026-12-11' }
    const record = { ...createdRecord, workOrder: { ...createdRecord.workOrder, visits: [visit] } }
    const withStatus = (status: string) => ({ ...record, workOrder: { ...record.workOrder, visits: [{ ...visit, status }] } })
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, canOverrideResponsibleDesigner: true, workOrders: [record] })
    mocks.transitionSurvey.mockResolvedValueOnce(withStatus('Cancelled'))
    const ui = renderVisitPreview()
    const actions = await ui.findByRole('button', { name: 'Actions' })
    expect(ui.getByText('2026-12-10')).toBeTruthy()
    expect(ui.getByText('2026-12-11')).toBeTruthy()
    expect(ui.getByText('Alex Surveyor — 555-0110')).toBeTruthy()
    expect(ui.getByText('100 Example Road, Harbour City')).toBeTruthy()
    expect(ui.getByText('Morgan Mall · Leasing Manager 555-0199 morgan@example.test')).toBeTruthy()
    expect(ui.queryByRole('button', { name: 'Start Visit' })).toBeNull()
    fireEvent.pointerEnter(actions, { pointerType: 'mouse' })
    const menu = ui.getByRole('group', { name: 'Visit actions' })
    expect(within(menu).getAllByRole('button')).toHaveLength(3)
    fireEvent.pointerOut(actions, { pointerType: 'mouse', relatedTarget: within(menu).getByRole('button', { name: 'Complete Visit' }) })
    expect(menu.hidden).toBe(false)
    fireEvent.pointerLeave(actions, { pointerType: 'mouse' })
    expect(menu.hidden).toBe(true)
    fireEvent.pointerEnter(actions, { pointerType: 'mouse' })
    fireEvent.click(actions)
    fireEvent.pointerLeave(actions, { pointerType: 'mouse' })
    expect(menu.hidden).toBe(false)
    fireEvent.keyDown(actions, { key: 'Escape' })
    expect(menu.hidden).toBe(true)

    function choose(name: string) {
      fireEvent.pointerEnter(actions, { pointerType: 'mouse' })
      fireEvent.click(ui.getByRole('button', { name: name + ' Visit' }))
      return within(ui.getByRole('dialog', { name: name === 'Complete' ? 'Complete Visit 1' : 'Cancel Visit 1?' }))
    }
    expect(ui.queryByText('Statuses:')).toBeNull()
    for (const name of ['Cancel', 'Complete']) {
      const dialog = choose(name)
      fireEvent.click(dialog.getByRole('button', { name: 'Back' }))
      expect(ui.queryByRole('dialog')).toBeNull()
    }
    expect(mocks.transitionSurvey).not.toHaveBeenCalled()
    expect(mocks.confirmSurveyVisit).not.toHaveBeenCalled()
    expect(mocks.updateSurveyVisit).not.toHaveBeenCalled()

    fireEvent.pointerEnter(actions, { pointerType: 'mouse' })
    fireEvent.click(ui.getByRole('button', { name: 'Edit Visit' }))
    expect(ui.queryByRole('dialog', { name: 'Edit Visit 1?' })).toBeNull()
    const editor = within(ui.getByRole('dialog', { name: 'Edit Visit' }))
    fireEvent.click(editor.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(choose('Cancel').getByRole('button', { name: 'Confirm' }))
    const visitSummary = ui.getByRole('button', { name: /^Visit 1 — Initial Survey/, expanded: true })
    expect(await within(visitSummary).findByText('Cancelled')).toBeTruthy()
    expect(mocks.transitionSurvey).toHaveBeenLastCalledWith('/surveys/work-orders/work-order-1/visits/visit-1/cancel')
    expect(ui.queryByRole('button', { name: 'Actions' })).toBeNull()
  })

  it('keeps confirmation disabled for a user without designer permission', async () => {
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, workOrders: [createdRecord] })
    const ui = renderVisitPreview()
    fireEvent.click(await ui.findByRole('button', { name: 'Actions' }))
    const confirm = ui.getByRole<HTMLButtonElement>('button', { name: 'Complete Visit' })
    expect(confirm.disabled).toBe(true)
    fireEvent.click(confirm)
    expect(ui.queryByRole('dialog')).toBeNull()
  })

  it('confirms measurement results only after choosing that option in the dialog', async () => {
    const visit = { ...createdRecord.workOrder.visits[0], actualVisitDate: '2026-12-10' }
    const record = { ...createdRecord, workOrder: { ...createdRecord.workOrder, visits: [visit] } }
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, canOverrideResponsibleDesigner: true, workOrders: [record] })
    mocks.confirmSurveyVisit.mockResolvedValueOnce({
      ...record, workOrder: { ...record.workOrder, visits: [{ ...visit, status: 'Completed' }] },
    })
    const ui = renderVisitPreview()
    fireEvent.click(await ui.findByRole('button', { name: 'Actions' }))
    fireEvent.click(ui.getByRole('button', { name: 'Complete Visit' }))
    const dialog = within(ui.getByRole('dialog', { name: 'Complete Visit 1' }))
    expect(mocks.confirmSurveyVisit).not.toHaveBeenCalled()
    const complete = dialog.getByRole<HTMLButtonElement>('button', { name: 'Complete Visit' })
    expect(complete.disabled).toBe(true)
    fireEvent.click(dialog.getByRole('radio', { name: 'Results obtained' }))
    expect(mocks.confirmSurveyVisit).not.toHaveBeenCalled()
    fireEvent.click(complete)
    const visitSummary = ui.getByRole('button', { name: /^Visit 1 — Initial Survey/, expanded: true })
    expect(await within(visitSummary).findByText('Completed')).toBeTruthy()
    expect(mocks.confirmSurveyVisit).toHaveBeenCalledWith(record.workOrder.id, visit.id, {
      hasMeasurementResult: true, noResultReason: null,
    })
  })

  it('keeps visit notes and records a separate reason when there are no results', async () => {
    const visit = { ...createdRecord.workOrder.visits[0], findings: 'Previous observation' }
    const record = { ...createdRecord, workOrder: { ...createdRecord.workOrder, visits: [visit] } }
    const saved = { ...record, workOrder: { ...record.workOrder, visits: [{ ...visit, notes: 'No access' }] } }
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, canOverrideResponsibleDesigner: true, workOrders: [record] })
    mocks.updateSurveyVisit.mockRejectedValueOnce(new Error('Save failed')).mockResolvedValueOnce(saved)
    mocks.confirmSurveyVisit.mockResolvedValueOnce({
      ...saved, workOrder: { ...saved.workOrder, visits: [{ ...saved.workOrder.visits[0], status: 'Completed' }] },
    })
    const ui = renderVisitPreview()
    fireEvent.click(await ui.findByRole('button', { name: 'Actions' }))
    expect(ui.queryByRole('textbox', { name: 'Notes' })).toBeNull()
    fireEvent.click(ui.getByRole('button', { name: 'Edit Visit' }))
    const editor = within(ui.getByRole('dialog', { name: 'Edit Visit' }))
    const notes = editor.getByLabelText<HTMLTextAreaElement>('Notes')
    fireEvent.change(notes, { target: { value: 'No access' } })
    fireEvent.click(editor.getByRole('button', { name: 'Save' }))
    expect(await ui.findByText('Save failed')).toBeTruthy()
    expect(notes.value).toBe('No access')
    fireEvent.click(editor.getByRole('button', { name: 'Save' }))
    expect(await ui.findByText('No access')).toBeTruthy()
    expect(mocks.updateSurveyVisit).toHaveBeenLastCalledWith(record.workOrder.id, visit.id,
      expect.objectContaining({ findings: visit.findings, notes: 'No access' }))
    fireEvent.click(ui.getByRole('button', { name: 'Actions' }))
    fireEvent.click(ui.getByRole('button', { name: 'Complete Visit' }))
    const dialog = within(ui.getByRole('dialog', { name: 'Complete Visit 1' }))
    const complete = dialog.getByRole<HTMLButtonElement>('button', { name: 'Complete Visit' })
    expect(mocks.confirmSurveyVisit).not.toHaveBeenCalled()
    fireEvent.click(dialog.getByRole('radio', { name: 'Results obtained' }))
    expect(complete.disabled).toBe(true)
    expect(dialog.getByText(/Enter the actual visit date/)).toBeTruthy()
    fireEvent.click(dialog.getByRole('radio', { name: 'No results obtained' }))
    expect(complete.disabled).toBe(true)
    fireEvent.change(dialog.getByLabelText('Reason'), { target: { value: 'Mall was closed' } })
    fireEvent.click(complete)
    const visitSummary = ui.getByRole('button', { name: /^Visit 1 — Initial Survey/, expanded: true })
    expect(await within(visitSummary).findByText('Completed')).toBeTruthy()
    expect(mocks.confirmSurveyVisit).toHaveBeenCalledWith(record.workOrder.id, visit.id, {
      hasMeasurementResult: false, noResultReason: 'Mall was closed',
    })
    expect(ui.queryByRole('textbox', { name: 'Notes' })).toBeNull()
  })

  it('loads and filters real work orders inside the original register template', async () => {
    const html = readFileSync('public/stitch/screens/06-surveys-register.html', 'utf8')
    const doc = new DOMParser().parseFromString(html, 'text/html')
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      workOrders: Array.from({ length: 26 }, (_, index) => ({
        ...createdRecord,
        workOrder: { ...createdRecord.workOrder, id: String(index), surveyNumber: index + 1 },
      })),
    })
    await bindSurveyRegister(doc, null)
    expect(doc.querySelector('main h2')?.textContent).toBe('Surveys')
    expect(doc.getElementById('survey-count')?.textContent).toBe('26')
    expect(doc.querySelectorAll('tbody tr')).toHaveLength(25)
    expect(doc.querySelector('tbody')?.textContent).toContain('Alex Surveyor')
    doc.querySelector<HTMLButtonElement>('#survey-pagination button:last-child')!.click()
    expect(doc.querySelectorAll('tbody tr')).toHaveLength(1)
    expect(doc.querySelector('tbody')?.textContent).toContain('SV026')
    const filters = doc.getElementById('survey-filters')!
    expect(filters.hidden).toBe(true)
    doc.getElementById('toggle-advanced-filters')!.click()
    expect(filters.hidden).toBe(false)
    const brand = filters.querySelector<HTMLSelectElement>('[name=brand]')!
    brand.value = 'Brand One'
    brand.dispatchEvent(new Event('change', { bubbles: true }))
    expect(doc.querySelectorAll('tbody tr')).toHaveLength(25)
    const search = doc.querySelector<HTMLInputElement>('input[type=search]')!
    search.value = 'sv002-prj-001'
    search.dispatchEvent(new Event('input'))
    expect(doc.querySelectorAll('tbody tr')).toHaveLength(1)
    expect(doc.querySelector('tbody')?.textContent).toContain('SV002')
  })

  it('shows Active filters and Clear all on expansion, even before selection and after clearing', async () => {
    const html = readFileSync('public/stitch/screens/06-surveys-register.html', 'utf8')
    const doc = new DOMParser().parseFromString(html, 'text/html')
    await bindSurveyRegister(doc, null)
    const toggle = doc.getElementById('toggle-advanced-filters')!
    const row = doc.getElementById('active-chips-row')!
    const clear = doc.getElementById('clear-all-filters')!
    expect(row.hidden).toBe(true)
    toggle.click()
    expect(row.hidden).toBe(false)
    expect(row.textContent?.trim()).toMatch(/^Active filters:\s*Clear all$/)
    const status = doc.querySelector<HTMLSelectElement>('#filter-visitStatus')!
    status.value = 'Planned'
    status.dispatchEvent(new Event('change', { bubbles: true }))
    expect(row.textContent?.trim()).toMatch(/^Active filters:\s*Visit Status: Planned ×\s*Clear all$/)
    clear.click()
    expect(status.value).toBe('')
    expect(row.hidden).toBe(false)
    expect(row.textContent?.trim()).toMatch(/^Active filters:\s*Clear all$/)
    toggle.click()
    expect(row.hidden).toBe(true)
  })

  it('matches a single planned date and keeps removable filters visible when collapsed', async () => {
    const html = readFileSync('public/stitch/screens/06-surveys-register.html', 'utf8')
    const doc = new DOMParser().parseFromString(html, 'text/html')
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      workOrders: ['2026-12-09', '2026-12-10', '2026-12-11'].map((plannedSurveyDate, index) => ({
        ...createdRecord,
        workOrder: { ...createdRecord.workOrder, id: String(index), surveyNumber: index + 1,
          visits: [{ ...createdRecord.workOrder.visits[0], plannedDate: plannedSurveyDate }] },
      })),
    })
    await bindSurveyRegister(doc, null)
    const project = doc.querySelector<HTMLSelectElement>('#filter-projectId')!
    project.value = 'project-1'
    project.dispatchEvent(new Event('change', { bubbles: true }))
    const chips = doc.getElementById('active-chips-row')!
    expect(chips.textContent).toContain('Project No.: PRJ-001')
    const dates = doc.querySelectorAll<HTMLInputElement>('#survey-filters input[type=date]')
    expect(dates).toHaveLength(1)
    const toggle = doc.getElementById('toggle-advanced-filters')!
    toggle.click()
    dates[0].value = '2026-12-10'
    dates[0].dispatchEvent(new Event('change', { bubbles: true }))
    toggle.click()
    expect(chips.hidden).toBe(false)
    expect(doc.querySelectorAll('tbody tr')).toHaveLength(1)
    expect(doc.querySelector('tbody')?.textContent).toContain('SV002')
    const dateChip = Array.from(chips.querySelectorAll('button'))
      .find(button => button.textContent.includes('Planned Date: 2026-12-10'))
    dateChip!.click()
    expect(dates[0].value).toBe('')
    expect(doc.querySelectorAll('tbody tr')).toHaveLength(3)
    const search = doc.querySelector<HTMLInputElement>('main input[type=search]')!
    search.value = 'SV003'
    search.dispatchEvent(new Event('input'))
    expect(chips.querySelectorAll('.filter-chip')).toHaveLength(2)
    doc.getElementById('clear-all-filters')!.click()
    expect(chips.hidden).toBe(true)
    expect(search.value).toBe('')
    expect(doc.querySelector<HTMLSelectElement>('#filter-projectId')!.value).toBe('')
    expect(doc.querySelectorAll('tbody tr')).toHaveLength(3)
  })

  it('offers all filters, links to the saved preview and deletes only after confirmation', async () => {
    const html = readFileSync('public/stitch/screens/06-surveys-register.html', 'utf8')
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const dialog = doc.querySelector('dialog')!
    dialog.showModal = () => { dialog.open = true }
    dialog.close = () => { dialog.open = false }
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, workOrders: [createdRecord] })
    await bindSurveyRegister(doc, null)
    const choices = (name: string) => Array.from(doc.querySelectorAll(`#filter-${name} option`), option => option.textContent)
    expect(doc.querySelector('#filter-status')).toBeNull()
    const headings = Array.from(doc.querySelectorAll('thead th'), header => header.textContent)
    expect(headings.slice(2, 4)).toEqual(['Visit Type', 'Status'])
    expect(doc.querySelector('tbody .survey-status--planned')?.textContent).toBe('Planned')
    expect(choices('visitStatus')).toContain('Cancelled')
    expect(choices('visitType')).toContain('Follow-up Survey')
    expect(choices('report')).toContain('Ready')
    expect(choices('projectId')).toContain('PRJ-003')
    expect(choices('brand')).toContain('Brand Three')
    expect(choices('mall')).toContain('Mall Three')
    expect(doc.body.textContent).not.toContain('Service-Error State')
    expect(doc.body.textContent).not.toContain('Empty / No-Match State')

    const orderLink = doc.querySelector<HTMLAnchorElement>('tbody a')!
    expect(orderLink.textContent).toBe('SV001-PRJ-001')
    expect(orderLink.target).toBe('_top')
    const open = vi.fn((event: Event) => event.preventDefault())
    orderLink.addEventListener('click', open)
    doc.querySelector<HTMLTableCellElement>('tbody td')!.click()
    expect(open).toHaveBeenCalledTimes(1)
    const actions = doc.querySelector<HTMLButtonElement>('tbody button')!
    actions.dispatchEvent(new MouseEvent('mouseenter'))
    expect(open).toHaveBeenCalledTimes(1)
    const menu = doc.getElementById('survey-actions')!
    expect(menu.hidden).toBe(false)
    const [view, edit] = menu.querySelectorAll('a')
    actions.dispatchEvent(new MouseEvent('mouseleave', { relatedTarget: view }))
    expect(menu.hidden).toBe(false)
    expect(view.getAttribute('href')).toBe('/surveys/work-orders/preview?workOrderId=work-order-1')
    expect(orderLink.href).toBe(view.href)
    expect(edit.getAttribute('href')).toBe(view.getAttribute('href') + '&edit=1')
    menu.querySelector('button')!.click()
    expect(dialog.open).toBe(true)
    const save = () => dialog.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    expect(mocks.transitionSurvey).not.toHaveBeenCalled()
    mocks.transitionSurvey.mockRejectedValueOnce(new Error('Forbidden')).mockResolvedValueOnce({
      ...createdRecord,
      workOrder: {
        ...createdRecord.workOrder, status: 'Cancelled',
        visits: createdRecord.workOrder.visits.map(visit => ({ ...visit, status: 'Cancelled' })),
      },
    })
    save()
    await waitFor(() => expect(dialog.textContent).toContain('Forbidden'))
    expect(doc.querySelectorAll('tbody tr')).toHaveLength(1)
    save()
    await waitFor(() => expect(dialog.open).toBe(false))
    expect(mocks.transitionSurvey).toHaveBeenCalledWith('/surveys/work-orders/work-order-1/cancel')
    expect(doc.querySelector('main h2')?.textContent).toBe('Surveys')
    expect(doc.getElementById('survey-count')?.textContent).toBe('1')
    expect(doc.querySelector('tbody tr')?.textContent).toContain('Cancelled')
    expect(doc.querySelector('tbody .survey-status--cancelled')?.textContent).toBe('Cancelled')
  })

  it('renders a work order detail page from its direct route', async () => {
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, workOrders: [createdRecord] })
    render(
      <MemoryRouter initialEntries={['/surveys/work-orders/work-order-1']}>
        <Routes>
          <Route path="/surveys/work-orders/:workOrderId" element={<SurveyWorkspacePage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByText('Survey Work Order: SV001-PRJ-001')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByRole('button', { name: /Return to Surveys Register/ })).toBeTruthy()
  })

  it('restores expanded work orders after reload and remembers collapse', async () => {
    mocks.identityUser = { id: 'designer-1', jobPositionCode: 'DESIGNER' }
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, workOrders: [createdRecord] })
    const page = () => <MemoryRouter initialEntries={['/surveys']}><SurveyWorkspacePage /></MemoryRouter>

    const first = render(page())
    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    first.unmount()

    const second = render(page())
    const restored = (await screen.findAllByRole('button', { name: /PRJ-001_001_site_survey/ }))[0]
    expect(restored.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }))
    second.unmount()

    render(page())
    expect((await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
      .getAttribute('aria-expanded')).toBe('false')
  })

  it('does not restore another user’s expanded work orders', async () => {
    mocks.identityUser = { id: 'designer-1', jobPositionCode: 'DESIGNER' }
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, workOrders: [createdRecord] })
    const page = () => <MemoryRouter><SurveyWorkspacePage /></MemoryRouter>
    const first = render(page())
    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    first.unmount()

    mocks.identityUser = { id: 'designer-2', jobPositionCode: 'DESIGNER' }
    render(page())
    expect((await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
      .getAttribute('aria-expanded')).toBe('false')
  })

  it('pauses and cancels an active survey only after cancellation confirmation', async () => {
    mocks.fetchSurveyWorkspace.mockResolvedValue({ ...workspace, workOrders: [createdRecord] })
    render(
      <MemoryRouter initialEntries={['/surveys']}>
        <SurveyWorkspacePage />
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Pause survey' }))
    await waitFor(() => expect(mocks.transitionSurvey).toHaveBeenCalledWith(
      '/surveys/work-orders/work-order-1/pause',
    ))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel survey' }))
    expect(mocks.transitionSurvey).not.toHaveBeenCalledWith('/surveys/work-orders/work-order-1/cancel')
    fireEvent.click(screen.getByRole('button', { name: 'Confirm cancellation' }))
    await waitFor(() => expect(mocks.transitionSurvey).toHaveBeenCalledWith(
      '/surveys/work-orders/work-order-1/cancel',
    ))
  })

  it('offers resume instead of visit actions for a paused survey', async () => {
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      workOrders: [{ ...createdRecord, workOrder: { ...createdRecord.workOrder, status: 'Paused' } }],
    })
    render(
      <MemoryRouter initialEntries={['/surveys']}>
        <SurveyWorkspacePage />
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    expect((screen.getByRole('button', { name: 'Complete work order' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Resume survey' }))
    await waitFor(() => expect(mocks.transitionSurvey).toHaveBeenCalledWith(
      '/surveys/work-orders/work-order-1/resume',
    ))
    expect(screen.getByText('Resume the survey before continuing.')).toBeTruthy()
  })

  it('opens and closes the create dialog from the survey list', async () => {
    render(
      <MemoryRouter initialEntries={['/surveys']}>
        <SurveyWorkspacePage />
      </MemoryRouter>,
    )

    const createButton = await screen.findByRole('button', { name: 'Create survey' })
    await waitFor(() => expect((createButton as HTMLButtonElement).disabled).toBe(false))
    expect(createButton.closest('.survey-sticky-heading')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Site surveys' })).toBeNull()
    expect(screen.getAllByRole('heading', { name: 'Surveys' })).toHaveLength(1)
    expect(screen.getByRole('status', { name: 'Surveys count' }).textContent).toBe('0')
    expect(screen.getByText('Showing 0 of 0').closest('.survey-results-footer')).toBeTruthy()
    expect(screen.getByLabelText('Project Number')).toBeTruthy()
    expect(screen.getByLabelText('Visit Type')).toBeTruthy()
    expect(screen.getByLabelText('Visit Status')).toBeTruthy()
    expect(screen.getByRole('searchbox')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(createButton)

    expect(screen.getByRole('dialog', { name: 'Create survey' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close create survey dialog' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows creation time and current node on a collapsed survey record', async () => {
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      workOrders: [createdRecord],
    })

    render(
      <MemoryRouter initialEntries={['/surveys']}>
        <SurveyWorkspacePage />
      </MemoryRouter>,
    )

    const record = await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ })
    expect(record.getAttribute('aria-expanded')).toBe('false')
    expect(
      Array.from(record.querySelectorAll('.survey-work-order-summary > *'), (item) =>
        item.textContent?.trim(),
      ),
    ).toEqual([
      'PRJ-001_001_site_survey',
      'Initial Survey',
      `Created: ${formatDateTime(createdRecord.workOrder.createdAt)}`,
      'Designer: Not assigned',
      'Progress: Visit 1 · Planned',
    ])
  })

  it('collapses all expanded survey records with one action', async () => {
    const secondRecord: SurveyWorkspaceRecord = {
      ...createdRecord,
      projectId: 'project-2',
      projectNumber: 'PRJ-002',
      brandNameSnapshot: 'Brand Two',
      mallNameSnapshot: 'Mall Two',
      workOrder: {
        ...createdRecord.workOrder,
        id: 'work-order-2',
        surveyType: 'ReMeasurement',
      },
    }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      workOrders: [createdRecord, secondRecord],
    })

    render(
      <MemoryRouter initialEntries={['/surveys']}>
        <SurveyWorkspacePage />
      </MemoryRouter>,
    )

    const records = await screen.findAllByRole('button', { name: /site_survey/ })
    fireEvent.click(records[0])
    fireEvent.click(records[1])
    expect(records.map((record) => record.getAttribute('aria-expanded'))).toEqual(['true', 'true'])

    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }))
    expect(records.map((record) => record.getAttribute('aria-expanded'))).toEqual(['false', 'false'])
    expect((screen.getByRole('button', { name: 'Collapse all' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows the in-progress visit as the current node while the record is collapsed', async () => {
    const activeRecord: SurveyWorkspaceRecord = {
      ...createdRecord,
      workOrder: {
        ...createdRecord.workOrder,
        status: 'InProgress',
        visits: [
          { ...createdRecord.workOrder.visits[0], status: 'Completed' },
          {
            ...createdRecord.workOrder.visits[0],
            id: 'visit-2',
            status: 'InProgress',
            plannedDate: '2026-12-11',
          },
        ],
      },
    }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      workOrders: [activeRecord],
    })

    render(
      <MemoryRouter initialEntries={['/surveys']}>
        <SurveyWorkspacePage />
      </MemoryRouter>,
    )

    const record = await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ })
    expect(record.getAttribute('aria-expanded')).toBe('false')
    expect(record.textContent).toContain('Progress: Visit 2 · In Progress')
  })

  it('creates a project-linked work order with its first planned visit and personnel', async () => {
    mocks.fetchSurveyWorkspace
      .mockReset()
      .mockResolvedValueOnce(workspace)
      .mockResolvedValue({ ...workspace, workOrders: [createdRecord] })

    render(
      <MemoryRouter initialEntries={['/surveys?search=old&status=Completed&surveyType=FollowUpSurvey']}>
        <SurveyWorkspacePage />
      </MemoryRouter>,
    )

    const createButton = await screen.findByRole('button', { name: 'Create survey' })
    await waitFor(() => expect((createButton as HTMLButtonElement).disabled).toBe(false))
    expect(screen.queryByRole('heading', { name: 'Create survey' })).toBeNull()
    fireEvent.click(createButton)

    await screen.findByRole('heading', { name: 'Create survey' })
    const projectSelect = screen.getAllByLabelText('Project')[0] as HTMLSelectElement
    expect(projectSelect.value).toBe('project-1')
    expect(screen.getByText('Harbour City, 100 Example Road')).toBeTruthy()
    expect(screen.getByText('Morgan Mall · Leasing Manager')).toBeTruthy()
    expect(screen.queryByLabelText('Work order planned date (optional)')).toBeNull()

    fireEvent.change(screen.getByLabelText('Search projects'), {
      target: { value: 'North City' },
    })
    expect(Array.from(projectSelect.options, (option) => option.value)).toEqual([
      'project-1',
      'project-2',
    ])
    fireEvent.change(projectSelect, { target: { value: 'project-2' } })
    expect(screen.getByText('North City, 200 Other Road')).toBeTruthy()
    expect((screen.getByLabelText('Visit type') as HTMLSelectElement).value).toBe('')
    fireEvent.change(screen.getByLabelText('Visit type'), { target: { value: 'InitialSurvey' } })

    fireEvent.change(projectSelect, { target: { value: 'project-1' } })
    fireEvent.change(screen.getByLabelText('First visit planned date'), {
      target: { value: '2026-12-10' },
    })
    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Alex Surveyor' },
    })
    fireEvent.change(screen.getByLabelText('Phone'), {
      target: { value: '555-0110' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create survey work order' }))

    await waitFor(() => {
      expect(mocks.createSurveyWorkOrder).toHaveBeenCalledWith({
        projectId: 'project-1',
        surveyType: 'InitialSurvey',
        plannedSurveyDate: null,
        notes: null,
        firstVisitPlannedDate: '2026-12-10',
        firstVisitPersonnel: [{ name: 'Alex Surveyor', phone: '555-0110' }],
      })
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ })).toBeTruthy()
    await waitFor(() => {
      expect(mocks.fetchSurveyWorkspace).toHaveBeenLastCalledWith({
        projectId: undefined,
        surveyType: undefined,
        status: undefined,
        search: undefined,
      })
    })
  })

  it('blocks new surveys for projects with a completed work order even when records are filtered', async () => {
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      projects: workspace.projects.map((project) =>
        project.id === 'project-1' ? { ...project, hasNonCancelledWorkOrder: true } : project),
      workOrders: [],
    })
    render(
      <MemoryRouter initialEntries={['/surveys?status=Completed']}>
        <SurveyWorkspacePage />
      </MemoryRouter>,
    )

    const createButton = await screen.findByRole('button', { name: 'Create survey' })
    await waitFor(() => expect((createButton as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(createButton)
    const dialog = within(screen.getByRole('dialog', { name: 'Create survey' }))
    const projectSelect = dialog.getByLabelText('Project') as HTMLSelectElement
    const createOrder = dialog.getByRole('button', { name: 'Create survey work order' }) as HTMLButtonElement
    fireEvent.change(dialog.getByLabelText('First visit planned date'), {
      target: { value: '2026-12-10' },
    })
    expect(createOrder.disabled).toBe(true)
    expect(dialog.getByText(/This project already has a survey work order/)).toBeTruthy()
    fireEvent.change(projectSelect, { target: { value: 'project-2' } })
    expect(createOrder.disabled).toBe(false)
    fireEvent.change(projectSelect, { target: { value: 'project-1' } })
    expect(createOrder.disabled).toBe(true)
  })

  it('keeps work order and visit actions in their timeline locations', async () => {
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      workOrders: [createdRecord],
    })

    render(
      <MemoryRouter initialEntries={['/surveys']}>
        <SurveyWorkspacePage />
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    const createdEvent = screen.getByText('Work order created')
    expect(createdEvent.parentElement?.textContent).toContain(
      formatDateTime(createdRecord.workOrder.createdAt),
    )
    expect(createdEvent.closest('.survey-timeline-item')?.querySelector('button, a')).toBeNull()
    expect(screen.getByText('Survey timeline')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open project' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Edit details' }))
    expect(screen.getByLabelText('Work order notes').closest('.survey-project-summary')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close edit' }))
    expect(screen.queryByRole('button', { name: 'Status actions' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Start work order' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Complete work order' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cancel work order' })).toBeNull()
    expect(screen.queryByLabelText('Upload source file')).toBeNull()
    expect(screen.queryByLabelText('Work order notes')).toBeNull()
    expect(screen.queryByLabelText('Planned measurement date')).toBeNull()
    expect(screen.queryByLabelText('Measurement report')).toBeNull()

    expect(screen.queryByRole('button', { name: 'New visit' })).toBeNull()
    expect(screen.getByText('Complete the current visit before continuing.')).toBeTruthy()

    const visitToggle = screen.getByRole('button', { name: /^Survey visit 1/ })
    expect(visitToggle.textContent).toContain('2026')
    expect(visitToggle.textContent).toContain('Alex Surveyor')
    expect(visitToggle.textContent).toContain('555-0110')
    expect(visitToggle.querySelectorAll('.survey-visit-summary-line')).toHaveLength(1)
    expect(visitToggle.querySelectorAll('small')).toHaveLength(0)
    fireEvent.click(visitToggle)
    expect(screen.queryByRole('button', { name: 'Start visit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cancel visit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Complete visit' })).toBeNull()
    expect(screen.queryByLabelText('Measurement or source file')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Add measurement file' }))
    expect(screen.getByLabelText('Measurement or source file')).toBeTruthy()
    expect((screen.getByLabelText('File type') as HTMLSelectElement).value).toBe('MeasurementSketch')
  })

  it('shows the work order note in the project information card', async () => {
    const note = 'Confirm the mall access point before measuring.'
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      workOrders: [{
        ...createdRecord,
        workOrder: { ...createdRecord.workOrder, notes: note },
      }],
    })

    render(
      <MemoryRouter initialEntries={['/surveys']}>
        <SurveyWorkspacePage />
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    const summary = screen.getByLabelText('Selected project information')
    expect(summary.textContent).toContain('Work order note')
    expect(summary.textContent).toContain(note)
    expect(document.querySelector('.survey-work-order-notes')).toBeNull()
  })

  it('keeps terminal work order actions in the final timeline row', async () => {
    const completedRecord: SurveyWorkspaceRecord = {
      ...createdRecord,
      workOrder: {
        ...createdRecord.workOrder,
        id: 'completed-work-order',
        status: 'Completed',
        visits: [],
      },
    }
    const cancelledRecord: SurveyWorkspaceRecord = {
      ...createdRecord,
      workOrder: {
        ...createdRecord.workOrder,
        id: 'cancelled-work-order',
        status: 'Cancelled',
        visits: [],
      },
    }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      workOrders: [completedRecord, cancelledRecord],
    })

    render(
      <MemoryRouter initialEntries={['/surveys']}>
        <SurveyWorkspacePage />
      </MemoryRouter>,
    )

    const records = await screen.findAllByRole('button', { name: /PRJ-001_001_site_survey/ })
    fireEvent.click(records[0])
    fireEvent.click(records[1])

    const nextSteps = document.querySelectorAll('.survey-timeline-item--next-step')
    expect(nextSteps).toHaveLength(2)
    expect(nextSteps[0].textContent).toContain('Work order completed.')
    expect(nextSteps[1].querySelector('a')?.textContent).toBe('Open project')
    expect(nextSteps[1].querySelector('button')).toBeNull()

  })

  it('lets the responsible Designer choose Done and confirm a visit with both files', async () => {
    const designerId = 'designer-1'
    mocks.identityUser = { id: designerId, jobPositionCode: 'DESIGNER' }
    const project = { ...workspace.projects[0], responsibleDesignerId: designerId }
    const file = {
      id: 'file-1', originalFileName: 'sketch.png', contentType: 'image/png',
      fileSize: 10, uploadedAt: '2026-12-05T00:00:00Z',
    }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      projects: [project],
      workOrders: [{
        ...createdRecord,
        workOrder: {
          ...createdRecord.workOrder,
          visits: [{
            ...createdRecord.workOrder.visits[0],
            actualVisitDate: '2026-12-10',
            files: [{ category: 'MeasurementSketch', file }],
            visitReportFile: { ...file, id: 'report-1' },
          }],
        },
      }],
    })

    render(
      <MemoryRouter initialEntries={['/surveys']}>
        <SurveyWorkspacePage />
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Visit 1 status: Planned' }))
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm completion' }))
    await waitFor(() => expect(mocks.confirmSurveyVisit).toHaveBeenCalledWith(
      'work-order-1', 'visit-1', { hasMeasurementResult: true, noResultReason: null },
    ))
  })

  it.each(['Planned', 'InProgress'])('shows Done next to the %s status on hover', async (status) => {
    mocks.identityUser = { id: 'designer-1', jobPositionCode: 'DESIGNER' }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      projects: [{ ...workspace.projects[0], responsibleDesignerId: 'designer-1' }],
      workOrders: [{
        ...createdRecord,
        workOrder: {
          ...createdRecord.workOrder,
          visits: [{ ...createdRecord.workOrder.visits[0], status }],
        },
      }],
    })
    render(<MemoryRouter><SurveyWorkspacePage /></MemoryRouter>)

    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    const visit = screen.getByRole('button', { name: /^Survey visit 1/ })
    const statusButton = screen.getByRole('button', { name: `Visit 1 status: ${status === 'InProgress' ? 'In Progress' : status}` })
    fireEvent.mouseEnter(statusButton.parentElement!)
    const done = screen.getByRole('button', { name: 'Done' })
    expect(done.closest('.survey-visit-status-menu')).toBe(statusButton.parentElement)
    expect(visit.getAttribute('aria-expanded')).toBe('false')
    fireEvent.mouseLeave(statusButton.parentElement!)
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull()
    fireEvent.mouseEnter(statusButton.parentElement!)
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(visit.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('button', { name: 'Confirm completion' })).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: 'Usable measurement result recorded' }))
  })

  it('supports opening the status menu by keyboard and closing it with Escape', async () => {
    mocks.identityUser = { id: 'designer-1', jobPositionCode: 'DESIGNER' }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      projects: [{ ...workspace.projects[0], responsibleDesignerId: 'designer-1' }],
      workOrders: [createdRecord],
    })
    render(<MemoryRouter><SurveyWorkspacePage /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    const statusButton = screen.getByRole('button', { name: 'Visit 1 status: Planned' })
    statusButton.focus()
    fireEvent.click(statusButton)
    const done = screen.getByRole('button', { name: 'Done' })
    done.focus()
    fireEvent.keyDown(done, { key: 'Escape' })
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull()
    expect(document.activeElement).toBe(statusButton)
  })

  it('disables Done in the status menu while the survey is paused', async () => {
    mocks.identityUser = { id: 'designer-1', jobPositionCode: 'DESIGNER' }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      projects: [{ ...workspace.projects[0], responsibleDesignerId: 'designer-1' }],
      workOrders: [{ ...createdRecord, workOrder: { ...createdRecord.workOrder, status: 'Paused' } }],
    })
    render(<MemoryRouter><SurveyWorkspacePage /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    const statusButton = screen.getByRole('button', { name: 'Visit 1 status: Planned' })
    fireEvent.mouseEnter(statusButton.parentElement!)
    expect((screen.getByRole('button', { name: 'Done' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Resume the survey before confirming this visit.')).toBeTruthy()
  })

  it('opens the confirmation for the selected visit', async () => {
    mocks.identityUser = { id: 'designer-1', jobPositionCode: 'DESIGNER' }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      projects: [{ ...workspace.projects[0], responsibleDesignerId: 'designer-1' }],
      workOrders: [{
        ...createdRecord,
        workOrder: {
          ...createdRecord.workOrder,
          visits: [
            { ...createdRecord.workOrder.visits[0], status: 'Completed' },
            { ...createdRecord.workOrder.visits[0], id: 'visit-2', surveyType: 'ReMeasurement' },
          ],
        },
      }],
    })
    render(<MemoryRouter><SurveyWorkspacePage /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    const statusButton = screen.getByRole('button', { name: 'Visit 2 status: Planned' })
    fireEvent.mouseEnter(statusButton.parentElement!)
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(within(statusButton.closest('.survey-visit')!).getByRole('button', { name: 'Confirm completion' })).toBeTruthy()
  })

  it('explains the actual visit date requirement before confirmation', async () => {
    const designerId = 'designer-1'
    mocks.identityUser = { id: designerId, jobPositionCode: 'DESIGNER' }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      projects: [{ ...workspace.projects[0], responsibleDesignerId: designerId }],
      workOrders: [createdRecord],
    })
    render(<MemoryRouter><SurveyWorkspacePage /></MemoryRouter>)

    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Visit 1 status: Planned' }))
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.getByText('Visit files and reports are optional.')).toBeTruthy()
    expect(screen.getByText('Record the actual visit date using Edit visit before confirming.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Confirm completion' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('confirms an additional visit without files', async () => {
    mocks.identityUser = { id: 'designer-1', jobPositionCode: 'DESIGNER' }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      projects: [{ ...workspace.projects[0], responsibleDesignerId: 'designer-1' }],
      workOrders: [{
        ...createdRecord,
        workOrder: {
          ...createdRecord.workOrder,
          visits: [
            { ...createdRecord.workOrder.visits[0], status: 'Completed' },
            { ...createdRecord.workOrder.visits[0], id: 'visit-2', actualVisitDate: '2026-12-10' },
          ],
        },
      }],
    })
    render(<MemoryRouter><SurveyWorkspacePage /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Visit 2 status: Planned' }))
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.getByText('Visit files and reports are optional.')).toBeTruthy()
    const confirm = screen.getByRole('button', { name: 'Confirm completion' }) as HTMLButtonElement
    expect(confirm.disabled).toBe(false)
    fireEvent.click(confirm)
    await waitFor(() => expect(mocks.confirmSurveyVisit).toHaveBeenCalledWith(
      'work-order-1', 'visit-2', { hasMeasurementResult: true, noResultReason: null },
    ))
  })

  it('keeps the no-result reason requirement for an optional-file visit', async () => {
    mocks.identityUser = { id: 'designer-1', jobPositionCode: 'DESIGNER' }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      projects: [{ ...workspace.projects[0], responsibleDesignerId: 'designer-1' }],
      workOrders: [{
        ...createdRecord,
        workOrder: {
          ...createdRecord.workOrder,
          visits: [{
            ...createdRecord.workOrder.visits[0],
            surveyType: 'FollowUpSurvey',
            visitReportFile: {
              id: 'report-1', originalFileName: 'report.pdf', contentType: 'application/pdf',
              fileSize: 10, uploadedAt: '2026-12-05T00:00:00Z',
            },
          }],
        },
      }],
    })
    render(<MemoryRouter><SurveyWorkspacePage /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Visit 1 status: Planned' }))
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect((screen.getByRole('button', { name: 'Confirm completion' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Usable measurement result recorded' }))
    const reason = screen.getByLabelText('Reason no usable result is available') as HTMLTextAreaElement
    expect(reason.required).toBe(true)
    fireEvent.change(reason, { target: { value: 'No usable result' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm completion' }))
    await waitFor(() => expect(mocks.confirmSurveyVisit).toHaveBeenCalledWith(
      'work-order-1', 'visit-1', { hasMeasurementResult: false, noResultReason: 'No usable result' },
    ))
  })

  it('shows the development administrator override and enables Done', async () => {
    mocks.identityUser = { id: 'admin', jobPositionCode: 'ENGINEER' }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      canOverrideResponsibleDesigner: true,
      canDeleteWorkOrders: true,
      workOrders: [createdRecord],
    })
    render(<MemoryRouter><SurveyWorkspacePage /></MemoryRouter>)

    expect(await screen.findByText(/administrator survey confirmation override is active/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /PRJ-001_001_site_survey/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Visit 1 status: Planned' }))
    expect((screen.getByRole('button', { name: 'Done' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('hides visit completion from a Designer not assigned to the project', async () => {
    mocks.identityUser = { id: 'another-designer', jobPositionCode: 'DESIGNER' }
    const project = { ...workspace.projects[0], responsibleDesignerId: 'designer-1' }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      projects: [project],
      workOrders: [createdRecord],
    })

    render(
      <MemoryRouter initialEntries={['/surveys']}>
        <SurveyWorkspacePage />
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Visit 1 status: Planned' }))
    expect((screen.getByRole('button', { name: 'Done' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Only the assigned responsible Designer can confirm this visit.')).toBeTruthy()
  })

  it('lets the responsible Designer explicitly complete a survey after all visits are resolved', async () => {
    const designerId = 'designer-1'
    mocks.identityUser = { id: designerId, jobPositionCode: 'DESIGNER' }
    const project = { ...workspace.projects[0], responsibleDesignerId: designerId }
    const resolvedVisitRecord: SurveyWorkspaceRecord = {
      ...createdRecord,
      workOrder: {
        ...createdRecord.workOrder,
        status: 'InProgress',
        finalSurveyReportFile: {
          id: 'report-1',
          originalFileName: 'report.pdf',
          contentType: 'application/pdf',
          fileSize: 10,
          uploadedAt: '2026-12-05T00:00:00Z',
        },
        visits: createdRecord.workOrder.visits.map((visit) => ({
          ...visit,
          status: 'Completed',
        })),
      },
    }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      projects: [project],
      workOrders: [resolvedVisitRecord],
    })

    render(
      <MemoryRouter initialEntries={['/surveys']}>
        <SurveyWorkspacePage />
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Complete work order' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm work order completion' }))

    await waitFor(() => {
      expect(mocks.transitionSurvey).toHaveBeenCalledWith(
        '/surveys/work-orders/work-order-1/complete',
      )
    })
  })

  it('shows the current responsible designer in the work order summary', async () => {
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      projects: [{ ...workspace.projects[0], responsibleDesignerId: 'designer-1', responsibleDesignerName: 'Alex Designer' }],
      workOrders: [createdRecord],
    })
    render(<MemoryRouter><SurveyWorkspacePage /></MemoryRouter>)

    expect((await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ })).textContent)
      .toContain('Designer: Alex Designer')
  })

  it('explains completion prerequisites and retains final report upload', async () => {
    mocks.identityUser = { id: 'designer-1', jobPositionCode: 'DESIGNER' }
    mocks.uploadSurveyFile.mockResolvedValue(createdRecord)
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      projects: [{ ...workspace.projects[0], responsibleDesignerId: 'designer-1' }],
      workOrders: [createdRecord],
    })
    render(<MemoryRouter><SurveyWorkspacePage /></MemoryRouter>)

    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Complete work order' }))
    expect(screen.getByText('Complete or cancel the current visit first.')).toBeTruthy()
    expect(screen.getByText('A measurement report is required.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Confirm work order completion' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Upload measurement report' }))
    const file = new File(['report'], 'final-report.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByLabelText('Measurement report'), { target: { files: [file] } })
    const formDataGet = vi.spyOn(FormData.prototype, 'get').mockReturnValueOnce(file)
    fireEvent.click(screen.getByRole('button', { name: 'Upload measurement report' }))
    formDataGet.mockRestore()
    await waitFor(() => expect(mocks.uploadSurveyFile).toHaveBeenCalledWith(
      '/surveys/work-orders/work-order-1/final-report', file,
    ))
    expect(await screen.findByRole('button', { name: 'Confirm work order completion' })).toBeTruthy()
  })

  it('does not let an unassigned user submit the report or complete the survey', async () => {
    mocks.identityUser = { id: 'other', jobPositionCode: 'DESIGNER' }
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      projects: [{ ...workspace.projects[0], responsibleDesignerId: 'designer-1' }],
      workOrders: [createdRecord],
    })
    render(<MemoryRouter><SurveyWorkspacePage /></MemoryRouter>)

    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Complete work order' }))
    expect(screen.getByText('Only the assigned responsible Designer can complete this survey.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Confirm work order completion' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Upload measurement report' })).toBeNull()
  })

  it('creates an additional visit with an explicitly selected type', async () => {
    mocks.createSurveyVisit.mockResolvedValue(createdRecord)
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      workOrders: [{
        ...createdRecord,
        workOrder: {
          ...createdRecord.workOrder,
          visits: [{ ...createdRecord.workOrder.visits[0], status: 'Completed' }],
        },
      }],
    })
    render(<MemoryRouter><SurveyWorkspacePage /></MemoryRouter>)

    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    const nextStep = screen.getByRole('button', { name: 'Next step' })
    fireEvent.mouseEnter(nextStep.parentElement!)
    expect(screen.getByRole('button', { name: 'Add visit' })).toBeTruthy()
    fireEvent.mouseLeave(nextStep.parentElement!)
    fireEvent.click(nextStep)
    fireEvent.click(screen.getByRole('button', { name: 'Add visit' }))
    fireEvent.change(screen.getByLabelText('Visit type'), { target: { value: 'FollowUpSurvey' } })
    fireEvent.change(screen.getByLabelText('Planned measurement date'), { target: { value: '2026-12-15' } })
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Surveyor' } })
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '555-0101' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create visit' }))
    await waitFor(() => expect(mocks.createSurveyVisit).toHaveBeenCalledWith(
      'work-order-1', 'FollowUpSurvey', '2026-12-15', [{ name: 'Surveyor', phone: '555-0101' }],
    ))
  })

  it('offers another visit after a cancelled visit', async () => {
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      workOrders: [{
        ...createdRecord,
        workOrder: {
          ...createdRecord.workOrder,
          visits: [{ ...createdRecord.workOrder.visits[0], status: 'Cancelled' }],
        },
      }],
    })
    render(<MemoryRouter><SurveyWorkspacePage /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /PRJ-001_001_site_survey/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add visit' }))
    expect(screen.getByLabelText('Visit type')).toBeTruthy()
  })
})
