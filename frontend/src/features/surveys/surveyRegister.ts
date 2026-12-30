import { workspacePageSize } from '../../components/WorkspaceTable'
import { surveyActions } from './surveyActions'
import { fetchSurveyWorkspace } from '../../lib/api'
import type { SurveyWorkspace } from '../../types'
import { visitTypes, visitTypeLabel, surveyIdentifier, surveyPreviewUrl, surveyRegisterVisit } from './surveyTypes'

function label(value: string) {
  return value.replace(/([a-z])([A-Z])/g, '$1 $2')
}

function registerRows(workspace: SurveyWorkspace) {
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

function renderRow(template: HTMLTemplateElement, row: SurveyRow, bindActions: ReturnType<typeof surveyActions>) {
  const tr = template.content.firstElementChild!.cloneNode(true) as HTMLTableRowElement
  const cells = tr.cells
  cells[0].textContent = row.projectNumber
  const view = cells[1].querySelector('a')!
  view.href = surveyPreviewUrl(row.id)
  view.textContent = row.number
  tr.onclick = event => {
    const target = event.target as Element
    if (target.closest('a, button') || cells[cells.length - 1].contains(target)) return
    if (tr.ownerDocument.getSelection()?.isCollapsed === false) return
    view.click()
  }
  cells[2].firstElementChild!.textContent = row.visit
  cells[2].lastElementChild!.textContent = row.next
  if (row.visitStatus) {
    const status = cells[3].firstElementChild!
    status.textContent = row.visitStatus
    status.classList.add(`survey-status--${row.visitStatus.replaceAll(' ', '').toLowerCase()}`)
  } else {
    cells[3].textContent = '—'
  }
  cells[4].textContent = row.plannedDate || '—'
  cells[5].textContent = row.personnel
  cells[6].firstElementChild!.textContent = row.report
  const trigger = tr.querySelector('button')!
  trigger.setAttribute('aria-label', `Actions for ${row.number}`)
  bindActions(trigger, row)
  return tr
}

export function bindSurveyRegister(
  doc: Document | HTMLElement,
  projectId: string | null,
  onCreate?: (workspace: SurveyWorkspace, projectId: string) => void,
  signal?: AbortSignal,
  onProject?: (project?: SurveyWorkspace['projects'][number]) => void,
) {
  const owner = doc.ownerDocument ?? doc as Document
  const controller = new AbortController()
  const create = doc.querySelector<HTMLButtonElement>('#create-survey')!
  const template = doc.querySelector<HTMLTemplateElement>('#survey-row')!
  const body = doc.querySelector('tbody')!
  const count = doc.querySelector<HTMLElement>('#survey-count')!
  const search = doc.querySelector<HTMLInputElement>('main input[type=search]')!
  const toggle = doc.querySelector<HTMLElement>('#toggle-advanced-filters')!
  const filters = doc.querySelector<HTMLElement>('#survey-filters')!
  const selects = Array.from(filters.querySelectorAll('select'))
  const plannedDate = filters.querySelector('input')!
  const chips = doc.querySelector<HTMLElement>('#active-chips-row')!
  const clearAll = doc.querySelector<HTMLElement>('#clear-all-filters')!
  const projectFilter = filters.querySelector<HTMLSelectElement>('#filter-projectId')!
  if (projectId) projectFilter.parentElement!.hidden = true
  const filterFields = [search, ...selects, plannedDate].filter(field => !projectId || field !== projectFilter)
  const footer = doc.querySelector<HTMLElement>('#survey-pagination')!
  const summary = footer.firstElementChild!
  const controls = footer.lastElementChild!
  const [previous, current, normal, next] = controls.querySelectorAll('button')
  controls.replaceChildren()
  let rows: SurveyRow[] = []
  let page = 1
  let workspace: SurveyWorkspace
  const bindActions = surveyActions(owner, cancelled => {
    const workOrders = workspace.workOrders.map(record =>
      record.workOrder.id === cancelled.workOrder.id ? cancelled : record)
    const projectOrders = workOrders.filter(record => record.projectId === cancelled.projectId)
    const projects = workspace.projects.map(project => project.id === cancelled.projectId ? {
      ...project,
      hasUnfinishedWorkOrder: projectOrders.some(record =>
        !['Completed', 'Cancelled'].includes(record.workOrder.status)),
      hasNonCancelledWorkOrder: projectOrders.some(record => record.workOrder.status !== 'Cancelled'),
    } : project)
    workspace = { ...workspace, workOrders, projects }
    rows = registerRows(workspace)
    draw()
  }, controller.signal)

  toggle.onclick = () => {
    filters.hidden = !filters.hidden
    filters.classList.toggle('hidden', filters.hidden)
    toggle.setAttribute('aria-expanded', String(!filters.hidden))
    renderChips()
  }

  function filterChanged() {
    page = 1
    draw()
  }

  function renderChips() {
    chips.querySelectorAll('.filter-chip').forEach(chip => chip.remove())
    const active = filterFields.filter(field => field.value.trim())
    chips.hidden = filters.hidden && active.length === 0
    for (const field of active) {
      const name = field === search ? 'Search' : field.labels![0].textContent
      const value = 'selectedOptions' in field ? field.selectedOptions[0].textContent : field.value.trim()
      const chip = owner.createElement('button')
      chip.type = 'button'
      chip.className = 'filter-chip inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container text-on-surface text-label-md hover:bg-surface-container-high'
      chip.textContent = `${name}: ${value} ×`
      chip.onclick = () => {
        field.value = ''
        filterChanged()
      }
      clearAll.before(chip)
    }
  }

  clearAll.onclick = () => {
    for (const field of filterFields) field.value = ''
    filterChanged()
  }

  function draw() {
    renderChips()
    const query = search.value.trim().toLocaleLowerCase()
    const matches = rows.filter(row =>
      selects.every(field => !field.value || row[field.name as keyof SurveyRow] === field.value)
      && (!plannedDate.value || row.plannedDate === plannedDate.value)
      && [row.number, row.projectNumber, row.brand, row.mall].some(value => value.toLocaleLowerCase().includes(query)))
    count.textContent = String(matches.length)
    count.hidden = false
    page = Math.min(page, Math.max(1, Math.ceil(matches.length / workspacePageSize)))
    const offset = (page - 1) * workspacePageSize
    const visible = matches.slice(offset, offset + workspacePageSize)
    body.replaceChildren(...visible.map(row => renderRow(template, row, bindActions)))
    summary.textContent = matches.length
      ? `Showing ${visible.length} of ${matches.length}`
      : 'No Survey Work Orders match your current filters'
    const pages = Math.ceil(matches.length / workspacePageSize)
    previous.disabled = page === 1
    next.disabled = page >= pages
    controls.replaceChildren(previous)
    for (let n = Math.max(1, page - 2); n <= Math.min(pages, page + 2); n++) {
      const button = (page === n ? current : normal).cloneNode(false) as HTMLButtonElement
      button.textContent = String(n)
      button.onclick = () => { page = n; draw() }
      controls.append(button)
    }
    controls.append(next)
  }

  async function load() {
    controls.replaceChildren()
    summary.textContent = 'Loading…'
    try {
      workspace = await fetchSurveyWorkspace(projectId ? { projectId } : {})
      if (controller.signal.aborted) return
      if (projectId) {
        workspace = {
          ...workspace,
          projects: workspace.projects.filter(project => project.id === projectId),
          workOrders: workspace.workOrders.filter(record => record.projectId === projectId),
        }
        const project = workspace.projects[0]
        onProject?.(project)
        if (!onProject) doc.querySelector('h1')!.textContent = project
          ? `${project.projectNumber} · ${project.brandNameSnapshot} · ${project.mallNameSnapshot} / Surveys`
          : 'Project Surveys'
      }
      rows = registerRows(workspace)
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
      for (const select of selects) {
        const key = select.name as keyof Omit<SurveyRow, 'canEdit' | 'canCancel'>
        const options = optionsByField[key]
        for (const row of rows) options.set(row[key], key === 'projectId' ? row.projectNumber : row[key])
        if (key === 'projectId' && projectId && !options.has(projectId)) options.set(projectId, 'Selected project')
        for (const [value, text] of options) {
          if (!value) continue
          const option = owner.createElement('option')
          option.value = value
          option.textContent = text
          select.append(option)
        }
        if (key === 'projectId' && projectId) select.value = projectId
      }
      create.hidden = !workspace.projects.some(project => project.canManageSurveys)
      create.disabled = !onCreate || create.hidden
      create.onclick = () => onCreate?.(workspace, projectId || projectFilter.value)
      previous.onclick = () => { page--; draw() }
      next.onclick = () => { page++; draw() }
      search.oninput = filters.onchange = filterChanged
      draw()
    } catch {
      if (controller.signal.aborted) return
      count.hidden = true
      summary.textContent = 'Unable to load survey work orders.'
      const retry = normal.cloneNode(false) as HTMLButtonElement
      retry.textContent = 'Retry'
      retry.onclick = load
      controls.replaceChildren(retry)
    }
  }
  signal?.addEventListener('abort', () => controller.abort(), { once: true })
  return load()
}
