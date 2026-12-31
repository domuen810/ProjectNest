import type { SurveyWorkspace } from '../../types'
import { visitTypes, visitTypeLabel, surveyIdentifier, surveyRegisterVisit } from './surveyTypes'

function label(value: string) {
  return value.replace(/([a-z])([A-Z])/g, '$1 $2')
}

export function registerRows(workspace: SurveyWorkspace) {
  const projects = new Map(workspace.projects.map(project => [project.id, project]))
  return workspace.workOrders.map(({ workOrder, projectId, projectNumber, brandNameSnapshot, mallNameSnapshot }) => {
    const { visits } = workOrder
    const visit = surveyRegisterVisit(visits)
    const next = visit && visits.slice(visits.indexOf(visit) + 1).find(item => item.status === 'Planned')
    const number = surveyIdentifier(workOrder.surveyNumber, projectNumber)
    return {
      id: workOrder.id, projectId, projectNumber, number,
      canEdit: projects.get(projectId)?.canManageSurveys === true &&
        !['Completed', 'Cancelled', 'Paused'].includes(workOrder.status),
      canCancel: workspace.canDeleteWorkOrders && workOrder.status === 'Planned' && !workOrder.finalSurveyReportFile &&
        workOrder.visits.every(item => item.status === 'Planned' && !item.visitReportFile && item.files.length === 0),
      brand: brandNameSnapshot,
      mall: mallNameSnapshot,
      designer: projects.get(projectId)?.responsibleDesignerName || 'Unassigned',
      visitType: visit ? visitTypeLabel(visit.surveyType) : '',
      visitStatus: visit ? label(visit.status) : '',
      visit: visit ? `Visit ${visits.indexOf(visit) + 1} · ${visitTypeLabel(visit.surveyType)}` : '—',
      next: next ? `Next: Visit ${visits.indexOf(next) + 1} · ${visitTypeLabel(next.surveyType)}` : '',
      plannedDate: visit?.plannedDate ?? workOrder.plannedSurveyDate ?? '',
      personnel: visit?.personnel.map(person => person.name).join(', ') || '—',
      report: workOrder.finalSurveyReportFile ? 'Ready' : 'Missing',
    }
  })
}

export type SurveyRow = ReturnType<typeof registerRows>[number]


export function cancelInWorkspace(workspace: SurveyWorkspace, cancelled: SurveyWorkspace['workOrders'][number]) {
  const workOrders = workspace.workOrders.map(record =>
    record.workOrder.id === cancelled.workOrder.id ? cancelled : record)
  const projectOrders = workOrders.filter(record => record.projectId === cancelled.projectId)
  const projects = workspace.projects.map(project => project.id === cancelled.projectId ? {
    ...project,
    hasUnfinishedWorkOrder: projectOrders.some(record =>
      !['Completed', 'Cancelled'].includes(record.workOrder.status)),
    hasNonCancelledWorkOrder: projectOrders.some(record => record.workOrder.status !== 'Cancelled'),
  } : project)
  return { ...workspace, projects, workOrders }
}

export function surveyOptions(workspace: SurveyWorkspace, rows: SurveyRow[]) {
  const optionsByField: Record<string, Map<string, string>> = {}
  function choices(values: string[]) {
    return new Map(values.map(value => [value, value]))
  }
  optionsByField.visitType = choices(Object.values(visitTypes))
  optionsByField.visitStatus = choices(['Planned', 'In Progress', 'Completed', 'Cancelled'])
  optionsByField.report = choices(['Ready', 'Missing'])
  optionsByField.projectId = new Map(workspace.projects.map(project => [project.id, project.projectNumber]))
  optionsByField.brand = choices(workspace.projects.map(project => project.brandNameSnapshot))
  optionsByField.mall = choices(workspace.projects.map(project => project.mallNameSnapshot))
  optionsByField.designer = choices(workspace.projects.map(project => project.responsibleDesignerName || 'Unassigned'))
  for (const key of Object.keys(optionsByField) as (keyof Omit<SurveyRow, 'canEdit' | 'canCancel'>)[]) {
    for (const row of rows) {
      if (row[key]) optionsByField[key].set(row[key], key === 'projectId' ? row.projectNumber : row[key])
    }
  }
  return optionsByField
}
