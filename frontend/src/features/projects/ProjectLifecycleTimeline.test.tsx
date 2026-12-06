import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import ProjectLifecycleTimeline from './ProjectLifecycleTimeline'
import type { Project, ProjectLifecycleTimeline as TimelineData } from '../../types'

const project: Project = {
  id: 'project-1',
  projectNumber: 'PRJ-001',
  storeId: 'store-1',
  projectNature: 0,
  projectCategory: 1,
  openingDate: '2027-03-15',
  brandNameSnapshot: 'Test Brand',
  mallNameSnapshot: 'Test Mall',
  brandPaymentPercentage: 60,
  mallPaymentPercentage: 40,
  status: 0,
  responsibleDesignerId: 'designer-1',
  createdAt: '2026-11-20T08:00:00Z',
}

const timeline: TimelineData = {
  projectCreatedAt: '2026-11-20T08:00:00Z',
  responsibleDesignerName: 'Test Designer',
  surveyStatus: 'Completed',
  designStatus: 'InProgress',
  productionStatus: 'NotStarted',
  surveyWorkOrders: [
    {
      id: 'survey-1',
      surveyNumber: 1,
      surveyType: 'InitialSurvey',
      status: 'Completed',
      plannedSurveyDate: '2026-11-25',
      createdAt: '2026-11-21T08:00:00Z',
      updatedAt: '2026-11-27T08:00:00Z',
      createdByName: null,
      notes: null,
      finalSurveyReportFile: null,
      visits: [
        {
          id: 'visit-1',
          surveyType: 'InitialSurvey',
          status: 'Completed',
          plannedDate: '2026-11-25',
          actualVisitDate: '2026-11-26',
          createdAt: '2026-11-25T08:00:00Z',
          updatedAt: '2026-11-27T08:00:00Z',
          findings: null,
          noResultReason: null,
          notes: null,
          confirmedAt: null,
          confirmedByDesignerName: null,
          personnel: [],
          files: [
            {
              category: 'SurveyForm',
              file: {
                id: 'survey-file-1',
                originalFileName: 'survey-pack.pdf',
                contentType: 'application/pdf',
                fileSize: 1024,
                uploadedAt: '2026-11-26T08:00:00Z',
              },
            },
          ],
          visitReportFile: null,
        },
      ],
    },
  ],
  drawingRevisions: [
    {
      id: 'drawing-1',
      stage: 'InitialDesign',
      revisionNumber: 'R01',
      isCurrent: true,
      createdAt: '2026-11-30T08:00:00Z',
      changeScope: 'FullSet',
      changeReason: 'ClientChange',
      changeSummary: null,
      feedbackOrChangeRequest: null,
      affectedPagesOrAreas: null,
      files: [
        {
          fileRole: 'Drawing',
          file: {
            id: 'drawing-file-1',
            originalFileName: 'concept.pdf',
            contentType: 'application/pdf',
            fileSize: 2048,
            uploadedAt: '2026-11-30T08:00:00Z',
          },
        },
      ],
    },
  ],
  productionOrders: [],
}

describe('ProjectLifecycleTimeline', () => {
  afterEach(cleanup)

  it('shows all nine stages and identifies unavailable future work when expanded', () => {
    render(<ProjectLifecycleTimeline project={project} timeline={timeline} />)

    expect(screen.getAllByRole('button', { name: /Project Initiation|Site Survey|Design|Factory Production|First Inspection|Packing & Dispatch|Site Construction \/ Installation|Second Inspection|Store Opening/ })).toHaveLength(9)

    const inspection = screen.getByRole('button', { name: /First Inspection/ })
    expect(inspection.textContent).toContain('Planned')
    fireEvent.click(inspection)

    const details = screen.getByRole('region', { name: /First Inspection/ })
    expect(within(details).getByText('Not available in MVP')).toBeTruthy()
    expect(details.textContent).toContain('follows factory pre-assembly')
  })

  it('expands one stage at a time, displays associated files, and collapses inline', () => {
    render(<ProjectLifecycleTimeline project={project} timeline={timeline} />)

    const survey = screen.getByRole('button', { name: /Site Survey/ })
    fireEvent.click(survey)
    const surveyDetails = screen.getByRole('region', { name: /Site Survey/ })
    expect(survey.getAttribute('aria-expanded')).toBe('true')
    expect(within(surveyDetails).getByText(/Survey · #001/)).toBeTruthy()
    expect(within(surveyDetails).getByText('Initial Survey visit')).toBeTruthy()
    expect(within(surveyDetails).getByText('survey-pack.pdf')).toBeTruthy()

    const design = screen.getByRole('button', { name: /Design/ })
    fireEvent.click(design)
    const designDetails = screen.getByRole('region', { name: /Design/ })
    expect(design.getAttribute('aria-expanded')).toBe('true')
    expect(survey.getAttribute('aria-expanded')).toBe('false')
    expect(surveyDetails.hasAttribute('hidden')).toBe(true)
    expect(within(designDetails).getByText('concept.pdf')).toBeTruthy()

    fireEvent.click(design)
    expect(design.getAttribute('aria-expanded')).toBe('false')
    expect(designDetails.hasAttribute('hidden')).toBe(true)
  })
})
