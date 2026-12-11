import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import SurveyWorkspacePage from './SurveyWorkspacePage'
import type { SurveyWorkspace, SurveyWorkspaceRecord } from '../../types'
import { formatDateTime } from '../../lib/format'

const mocks = vi.hoisted(() => ({
  fetchSurveyWorkspace: vi.fn(),
  createSurveyWorkOrder: vi.fn(),
  updateSurveyWorkOrder: vi.fn(),
  createSurveyVisit: vi.fn(),
  updateSurveyVisit: vi.fn(),
  confirmSurveyVisit: vi.fn(),
  transitionSurvey: vi.fn(),
  uploadSurveyFile: vi.fn(),
  downloadSurveyFile: vi.fn(),
  identityUser: null as { id: string; jobPositionCode: string } | null,
}))

vi.mock('../../lib/api', () => ({
  ...mocks,
  getErrorMessage: (error: unknown) =>
    error instanceof Error ? error.message : 'Unexpected error',
}))

vi.mock('../identity/IdentityContext', () => ({
  useIdentity: () => ({ user: mocks.identityUser }),
}))

const workspace: SurveyWorkspace = {
  canOverrideResponsibleDesigner: false,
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
    mocks.fetchSurveyWorkspace.mockResolvedValue(workspace)
    mocks.createSurveyWorkOrder.mockResolvedValue(createdRecord)
    mocks.transitionSurvey.mockResolvedValue(createdRecord)
    mocks.identityUser = null
  })

  afterEach(() => {
    cleanup()
    sessionStorage.clear()
    vi.clearAllMocks()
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

    expect(await screen.findByText('Survey Work Order: SWO-001')).toBeTruthy()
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
    expect(screen.queryByRole('heading', { name: 'Surveys' })).toBeNull()
    expect(screen.getByText('Showing 1–0 of 0 Survey Work Orders').closest('.survey-results-footer')).toBeTruthy()
    expect(screen.getByLabelText('Project Number')).toBeTruthy()
    expect(screen.getByLabelText('Measurement Occasion')).toBeTruthy()
    expect(screen.getByLabelText('Work Order Status')).toBeTruthy()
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
    expect((screen.getByLabelText('Measurement occasion') as HTMLSelectElement).value).toBe('InitialSurvey')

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

  it('blocks new surveys for projects with unfinished work orders even when records are filtered', async () => {
    mocks.fetchSurveyWorkspace.mockResolvedValue({
      ...workspace,
      projects: workspace.projects.map((project) =>
        project.id === 'project-1' ? { ...project, hasUnfinishedWorkOrder: true } : project),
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
    expect(dialog.getByText(/This project already has an unfinished survey/)).toBeTruthy()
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

  it('creates an additional visit without a visit type', async () => {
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
    expect(screen.queryByLabelText('Visit type')).toBeNull()
    fireEvent.change(screen.getByLabelText('Planned measurement date'), { target: { value: '2026-12-15' } })
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Surveyor' } })
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '555-0101' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create visit' }))
    await waitFor(() => expect(mocks.createSurveyVisit).toHaveBeenCalledWith(
      'work-order-1', '2026-12-15', [{ name: 'Surveyor', phone: '555-0101' }],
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
    expect(screen.queryByLabelText('Visit type')).toBeNull()
  })
})
