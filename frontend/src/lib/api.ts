import type {
  CreateProjectRequest,
  CreateIdentityUserRequest,
  CreateStoreRequest,
  IdentityUser,
  DrawingRevisionRecord,
  DesignApprovalRecord,
  ProductionOrderRecord,
  RegisterProject,
  JobPosition,
  ProjectLifecycleTimeline,
  Project,
  ProjectBrandOption,
  ProjectMallOption,
  SurveyPersonnel,
  SurveyWorkspace,
  SurveyWorkspaceRecord,
  Store,
  SystemRole,
  TimelineStoredFile,
  UpdateIdentityUserRequest,
  UpdateStoreIdentityRequest,
} from '../types'

const API_BASE_URL = '/api'

export const RECORD_COUNTS_CHANGED_EVENT = 'projectnest:record-counts-changed'

const projectFields = [
  'id',
  'projectNumber',
  'storeId',
  'projectNature',
  'projectCategory',
  'openingDate',
  'brandNameSnapshot',
  'mallNameSnapshot',
  'brandPaymentPercentage',
  'mallPaymentPercentage',
  'status',
] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isProject(value: unknown): value is Project {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.projectNumber === 'string' &&
    typeof value.storeId === 'string' &&
    typeof value.projectNature === 'number' &&
    typeof value.projectCategory === 'number' &&
    typeof value.openingDate === 'string' &&
    typeof value.brandNameSnapshot === 'string' &&
    typeof value.mallNameSnapshot === 'string' &&
    typeof value.brandPaymentPercentage === 'number' &&
    typeof value.mallPaymentPercentage === 'number' &&
    typeof value.status === 'number'
  )
}

function parseProject(value: unknown): Project {
  if (!isProject(value)) {
    throw new Error(
      `The projects API returned a project missing required fields: ${projectFields.join(', ')}.`,
    )
  }

  return value
}

function isTimelineStatus(value: unknown): value is ProjectLifecycleTimeline['surveyStatus'] {
  return (
    value === 'NotStarted' ||
    value === 'InProgress' ||
    value === 'Completed' ||
    value === 'Blocked'
  )
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function isArrayOf<T>(
  value: unknown,
  guard: (item: unknown) => item is T,
): value is T[] {
  return Array.isArray(value) && value.every(guard)
}

function isTimelineFile(value: unknown): value is TimelineStoredFile {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.originalFileName === 'string' &&
    typeof value.contentType === 'string' &&
    typeof value.fileSize === 'number' &&
    typeof value.uploadedAt === 'string'
  )
}

function isSurveyVisitFile(
  value: unknown,
): value is ProjectLifecycleTimeline['surveyWorkOrders'][number]['visits'][number]['files'][number] {
  return (
    isRecord(value) &&
    typeof value.category === 'string' &&
    isTimelineFile(value.file)
  )
}

function isSurveyVisit(
  value: unknown,
): value is ProjectLifecycleTimeline['surveyWorkOrders'][number]['visits'][number] {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.surveyType === 'string' &&
    typeof value.status === 'string' &&
    typeof value.plannedDate === 'string' &&
    isNullableString(value.actualVisitDate) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    isNullableString(value.findings) &&
    isNullableString(value.noResultReason) &&
    isNullableString(value.notes) &&
    isNullableString(value.confirmedAt) &&
    isNullableString(value.confirmedByDesignerName) &&
    isArrayOf(value.personnel, (person): person is { name: string; phone: string } =>
      isRecord(person) &&
      typeof person.name === 'string' &&
      typeof person.phone === 'string') &&
    isArrayOf(value.files, isSurveyVisitFile) &&
    (value.visitReportFile === null || isTimelineFile(value.visitReportFile))
  )
}

function isSurveyWorkOrder(
  value: unknown,
): value is ProjectLifecycleTimeline['surveyWorkOrders'][number] {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.surveyNumber === 'number' &&
    Number.isInteger(value.surveyNumber) &&
    value.surveyNumber > 0 &&
    typeof value.surveyType === 'string' &&
    typeof value.status === 'string' &&
    isNullableString(value.plannedSurveyDate) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    isNullableString(value.createdByName) &&
    isNullableString(value.notes) &&
    (value.finalSurveyReportFile === null || isTimelineFile(value.finalSurveyReportFile)) &&
    isArrayOf(value.visits, isSurveyVisit)
  )
}

function isDrawingRevisionFile(
  value: unknown,
): value is ProjectLifecycleTimeline['drawingRevisions'][number]['files'][number] {
  return (
    isRecord(value) &&
    typeof value.fileRole === 'string' &&
    isTimelineFile(value.file)
  )
}

function isDrawingRevision(
  value: unknown,
): value is ProjectLifecycleTimeline['drawingRevisions'][number] {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.stage === 'string' &&
    typeof value.revisionNumber === 'string' &&
    typeof value.isCurrent === 'boolean' &&
    typeof value.createdAt === 'string' &&
    typeof value.changeScope === 'string' &&
    typeof value.changeReason === 'string' &&
    isNullableString(value.changeSummary) &&
    isNullableString(value.feedbackOrChangeRequest) &&
    isNullableString(value.affectedPagesOrAreas) &&
    isArrayOf(value.files, isDrawingRevisionFile)
  )
}

function isProductionWorkshopProgress(
  value: unknown,
): value is ProjectLifecycleTimeline['productionOrders'][number]['workshopProgress'][number] {
  return (
    isRecord(value) &&
    typeof value.workshopName === 'string' &&
    typeof value.status === 'string' &&
    isNullableString(value.lastChangedAt) &&
    isNullableString(value.lastChangedByName)
  )
}

function isProductionOrder(
  value: unknown,
): value is ProjectLifecycleTimeline['productionOrders'][number] {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.orderNumber === 'string' &&
    typeof value.scope === 'string' &&
    typeof value.status === 'string' &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    isNullableString(value.currentDrawingRevisionNumber) &&
    isArrayOf(value.workshopProgress, isProductionWorkshopProgress)
  )
}

function parseProjectLifecycleTimeline(value: unknown): ProjectLifecycleTimeline {
  if (
    !isRecord(value) ||
    typeof value.projectCreatedAt !== 'string' ||
    (value.responsibleDesignerName !== null &&
      typeof value.responsibleDesignerName !== 'string') ||
    !isTimelineStatus(value.surveyStatus) ||
    !isTimelineStatus(value.designStatus) ||
    !isTimelineStatus(value.productionStatus) ||
    !isArrayOf(value.surveyWorkOrders, isSurveyWorkOrder) ||
    !isArrayOf(value.drawingRevisions, isDrawingRevision) ||
    !isArrayOf(value.productionOrders, isProductionOrder)
  ) {
    throw new Error('The project timeline API returned an invalid response.')
  }

  return {
    projectCreatedAt: value.projectCreatedAt,
    responsibleDesignerName: value.responsibleDesignerName,
    surveyStatus: value.surveyStatus,
    designStatus: value.designStatus,
    productionStatus: value.productionStatus,
    surveyWorkOrders: value.surveyWorkOrders,
    drawingRevisions: value.drawingRevisions,
    productionOrders: value.productionOrders,
  }
}

export function parseProjects(value: unknown): Project[] {
  if (!Array.isArray(value)) {
    throw new Error('The projects API returned an invalid response.')
  }

  return value.map(parseProject)
}

function isStore(value: unknown): value is Store {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.brandId === 'string' &&
    typeof value.brandName === 'string' &&
    typeof value.mallId === 'string' &&
    typeof value.mallName === 'string' &&
    (value.storeCode === null || typeof value.storeCode === 'string') &&
    (value.shopNumber === null || typeof value.shopNumber === 'string') &&
    (value.storeType === null || value.storeType === 0 || value.storeType === 1) &&
    typeof value.status === 'number'
  )
}

export function parseStores(value: unknown): Store[] {
  if (!Array.isArray(value)) {
    throw new Error('The stores API returned an invalid response.')
  }

  return value.map((store: unknown) => {
    if (!isStore(store)) {
      throw new Error('The stores API returned an invalid store.')
    }

    return store
  })
}

async function getJson(path: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(`${API_BASE_URL}${path}`, { signal })
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}.`)
  }

  return response.json()
}

export async function fetchProjects(signal?: AbortSignal): Promise<Project[]> {
  return parseProjects(await getJson('/projects', signal))
}

export async function fetchProject(
  projectId: string,
  signal?: AbortSignal,
): Promise<Project> {
  return parseProject(await getJson(`/projects/${projectId}`, signal))
}

export async function fetchProjectLifecycleTimeline(
  projectId: string,
  signal?: AbortSignal,
): Promise<ProjectLifecycleTimeline> {
  return parseProjectLifecycleTimeline(
    await getJson(`/projects/${projectId}/timeline`, signal),
  )
}

export async function fetchSurveyWorkspace(
  filters: {
    projectId?: string
    surveyType?: string
    status?: string
    search?: string
  } = {},
  signal?: AbortSignal,
): Promise<SurveyWorkspace> {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value)
  }
  const suffix = query.size > 0 ? `?${query.toString()}` : ''
  const value = await getJson(`/surveys${suffix}`, signal)
  if (
    !isRecord(value) ||
    !isArrayOf(value.projects, isSurveyProjectOption) ||
    !isArrayOf(value.workOrders, isSurveyWorkspaceRecord) ||
    typeof value.canOverrideResponsibleDesigner !== 'boolean' ||
    typeof value.canDeleteWorkOrders !== 'boolean'
  ) {
    throw new Error('The surveys API returned an invalid response.')
  }

  return {
    projects: value.projects,
    workOrders: value.workOrders,
    personnelNames: Array.isArray(value.personnelNames)
      ? value.personnelNames.filter((name): name is string => typeof name === 'string')
      : [],
    canOverrideResponsibleDesigner: value.canOverrideResponsibleDesigner,
    canDeleteWorkOrders: value.canDeleteWorkOrders,
  }
}

export async function fetchSurveyWorkOrder(
  workOrderId: string,
  signal?: AbortSignal,
): Promise<SurveyWorkspaceRecord> {
  return parseSurveyWorkspaceRecord(await getJson(`/surveys/work-orders/${workOrderId}`, signal))
}

function isSurveyProjectOption(value: unknown): value is SurveyWorkspace['projects'][number] {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.projectNumber === 'string' &&
    typeof value.brandNameSnapshot === 'string' &&
    typeof value.mallNameSnapshot === 'string' &&
    isNullableString(value.responsibleDesignerId) &&
    isNullableString(value.responsibleDesignerName) &&
    typeof value.openingDate === 'string' &&
    (value.initialArea === null || typeof value.initialArea === 'number') &&
    (value.measuredArea === null || typeof value.measuredArea === 'number') &&
    isNullableString(value.floor) &&
    isNullableString(value.shopNumber) &&
    isNullableString(value.mallContactName) &&
    isNullableString(value.mallContactPosition) &&
    isNullableString(value.mallContactPhone) &&
    isNullableString(value.mallContactEmail) &&
    typeof value.mallCity === 'string' &&
    typeof value.mallAddress === 'string' &&
    typeof value.hasUnfinishedWorkOrder === 'boolean' &&
    typeof value.hasNonCancelledWorkOrder === 'boolean' &&
    typeof value.canManageSurveys === 'boolean'
  )
}

function isSurveyWorkspaceRecord(value: unknown): value is SurveyWorkspaceRecord {
  return (
    isRecord(value) &&
    typeof value.projectId === 'string' &&
    typeof value.projectNumber === 'string' &&
    typeof value.brandNameSnapshot === 'string' &&
    typeof value.mallNameSnapshot === 'string' &&
    isSurveyWorkOrder(value.workOrder)
  )
}

export async function createSurveyWorkOrder(request: {
  projectId: string
  surveyType: string
  plannedSurveyDate: string | null
  notes: string | null
  firstVisitPlannedDate: string
  firstVisitPersonnel: SurveyPersonnel[]
}): Promise<SurveyWorkspaceRecord> {
  const record = await surveyJsonRequest('/surveys/work-orders', 'POST', request)
  window.dispatchEvent(new Event(RECORD_COUNTS_CHANGED_EVENT))
  return record
}

export async function deleteSurveyWorkOrder(workOrderId: string): Promise<void> {
  const token = await fetchRequestAntiforgeryToken()
  const response = await fetch(`${API_BASE_URL}/surveys/work-orders/${encodeURIComponent(workOrderId)}`, {
    method: 'DELETE',
    headers: { RequestVerificationToken: token },
  })
  if (!response.ok) throw new Error((await getApiErrorMessages(response)).join(' '))
  window.dispatchEvent(new Event(RECORD_COUNTS_CHANGED_EVENT))
}

export async function updateSurveyWorkOrder(
  workOrderId: string,
  request: {
    plannedSurveyDate: string | null
    notes: string | null
    firstVisit?: { visitId: string; plannedDate: string; personnel: SurveyPersonnel[] }
  },
): Promise<SurveyWorkspaceRecord> {
  return surveyJsonRequest(`/surveys/work-orders/${workOrderId}`, 'PUT', request)
}

export async function createSurveyVisit(
  workOrderId: string,
  surveyType: string,
  plannedDate: string,
  personnel: SurveyPersonnel[],
): Promise<SurveyWorkspaceRecord> {
  return surveyJsonRequest(`/surveys/work-orders/${workOrderId}/visits`, 'POST', {
    surveyType,
    plannedDate,
    personnel,
  })
}

export async function updateSurveyVisit(
  workOrderId: string,
  visitId: string,
  request: {
    plannedDate: string
    actualVisitDate: string | null
    personnel: { name: string; phone: string }[]
    findings: string | null
    notes: string | null
  },
): Promise<SurveyWorkspaceRecord> {
  return surveyJsonRequest(
    `/surveys/work-orders/${workOrderId}/visits/${visitId}`,
    'PUT',
    request,
  )
}

export async function transitionSurvey(
  path: string,
): Promise<SurveyWorkspaceRecord> {
  return surveyJsonRequest(path, 'POST')
}

export async function confirmSurveyVisit(
  workOrderId: string,
  visitId: string,
  request: { hasMeasurementResult: boolean; noResultReason: string | null },
): Promise<SurveyWorkspaceRecord> {
  return surveyJsonRequest(
    `/surveys/work-orders/${workOrderId}/visits/${visitId}/confirm`,
    'POST',
    request,
  )
}

export async function uploadSurveyFile(
  path: string,
  file: File,
): Promise<SurveyWorkspaceRecord> {
  const formData = new FormData()
  formData.append('file', file)
  const token = await fetchRequestAntiforgeryToken()
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: { RequestVerificationToken: token },
    body: formData,
  })
  if (!response.ok) {
    throw new Error((await getApiErrorMessages(response)).join(' '))
  }

  return parseSurveyWorkspaceRecord(await response.json())
}

export function surveyFileDownloadUrl(storedFileId: string) {
  return `${API_BASE_URL}/surveys/files/${encodeURIComponent(storedFileId)}/download`
}

export function deleteSurveyFile(workOrderId: string, fileId: string, visitId?: string): Promise<SurveyWorkspaceRecord> {
  const path = `/surveys/work-orders/${encodeURIComponent(workOrderId)}/files/${encodeURIComponent(fileId)}`
  return surveyJsonRequest(visitId ? path + '?visitId=' + encodeURIComponent(visitId) : path, 'DELETE')
}

export async function downloadSurveyFile(
  storedFileId: string,
  originalFileName: string,
): Promise<void> {
  const response = await fetch(surveyFileDownloadUrl(storedFileId))
  if (!response.ok) {
    throw new Error((await getApiErrorMessages(response)).join(' '))
  }

  const objectUrl = URL.createObjectURL(await response.blob())
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = originalFileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}

export async function saveSurveySourceArchive(url: string, suggestedName: string, view: Window): Promise<void> {
  const pickerWindow = view as Window & {
    showSaveFilePicker?: (options: {
      suggestedName: string
      types: { description: string; accept: Record<string, string[]> }[]
    }) => Promise<FileSystemFileHandle>
  }
  if (!pickerWindow.showSaveFilePicker) {
    throw new Error('This browser cannot choose a save location here. Open this page in a browser that supports the save picker.')
  }

  let file: FileSystemFileHandle
  try {
    file = await pickerWindow.showSaveFilePicker({
      suggestedName,
      types: [{ description: 'ZIP archive', accept: { 'application/zip': ['.zip'] } }],
    })
  } catch (error) {
    if (error && typeof error === 'object' && 'name' in error && error.name === 'AbortError') return
    throw error
  }

  const response = await fetch(url)
  if (!response.ok) {
    throw new Error((await getApiErrorMessages(response)).join(' '))
  }
  if (!response.body) throw new Error('The source file archive was empty.')
  await response.body.pipeTo(await file.createWritable())
}

async function surveyJsonRequest(
  path: string,
  method: 'POST' | 'PUT' | 'DELETE',
  body?: unknown,
): Promise<SurveyWorkspaceRecord> {
  const token = await fetchRequestAntiforgeryToken()
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      RequestVerificationToken: token,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  if (!response.ok) {
    throw new Error((await getApiErrorMessages(response)).join(' '))
  }

  return parseSurveyWorkspaceRecord(await response.json())
}

export async function fetchRequestAntiforgeryToken(): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/surveys/antiforgery`)
  if (!response.ok) {
    throw new Error((await getApiErrorMessages(response)).join(' '))
  }

  const value: unknown = await response.json()
  if (!isRecord(value) || typeof value.requestToken !== 'string') {
    throw new Error('The API did not return an antiforgery token.')
  }

  return value.requestToken
}

function parseSurveyWorkspaceRecord(value: unknown): SurveyWorkspaceRecord {
  if (!isSurveyWorkspaceRecord(value)) {
    throw new Error('The surveys API returned an invalid work order.')
  }

  return value
}

export async function fetchStores(signal?: AbortSignal): Promise<Store[]> {
  return parseStores(await getJson('/stores', signal))
}

export async function fetchDirectory(kind: 'brands' | 'malls', signal?: AbortSignal) {
  const values = await getJson(`/${kind}`, signal)
  if (!Array.isArray(values)) throw new Error('Invalid directory response.')
  return values.map(item => {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.name !== 'string' ||
        typeof item.code !== 'string' || typeof item.isActive !== 'boolean') {
      throw new Error('Invalid directory record.')
    }
    return { id: item.id, name: item.name, code: item.code, isActive: item.isActive }
  })
}

export async function fetchProjectBrands(signal?: AbortSignal): Promise<ProjectBrandOption[]> {
  const value = await getJson('/project-reference/brands', signal)
  if (!Array.isArray(value)) throw new Error('The Brand options API returned an invalid response.')
  if (!value.every((item) => isRecord(item) && typeof item.id === 'string' && typeof item.name === 'string' && typeof item.code === 'string')) {
    throw new Error('The Brand options API returned an invalid Brand.')
  }
  return value as ProjectBrandOption[]
}

export async function fetchProjectMalls(signal?: AbortSignal): Promise<ProjectMallOption[]> {
  const value = await getJson('/project-reference/malls', signal)
  if (!Array.isArray(value)) throw new Error('The Mall options API returned an invalid response.')
  if (!value.every((item) => isRecord(item) && typeof item.id === 'string' && typeof item.name === 'string' && typeof item.code === 'string' && typeof item.city === 'string')) {
    throw new Error('The Mall options API returned an invalid Mall.')
  }
  return value as ProjectMallOption[]
}

function isDrawingRevisionRecord(value: unknown): value is DrawingRevisionRecord {
  return isRecord(value) && typeof value.id === 'string' && typeof value.projectId === 'string' &&
    typeof value.projectNumber === 'string' && typeof value.revisionNumber === 'string' &&
    typeof value.stage === 'string' && typeof value.isCurrent === 'boolean' && Array.isArray(value.files)
}

export async function fetchDrawingRevisions(projectId?: string, signal?: AbortSignal): Promise<DrawingRevisionRecord[]> {
  const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''
  const value = await getJson(`/drawings${query}`, signal)
  if (!Array.isArray(value) || !value.every(isDrawingRevisionRecord)) throw new Error('The Drawings API returned an invalid response.')
  return value
}

export async function fetchDesignApprovals(projectId: string, signal?: AbortSignal): Promise<DesignApprovalRecord[]> {
  const value = await getJson(`/projects/${encodeURIComponent(projectId)}/design-approval`, signal)
  if (!Array.isArray(value) || !value.every(item => isRecord(item) &&
    typeof item.drawingRevisionId === 'string' && typeof item.revisionNumber === 'string' &&
    typeof item.approvedBy === 'string' && typeof item.approvedAt === 'string')) {
    throw new Error('The Design Approvals API returned an invalid response.')
  }
  return value as DesignApprovalRecord[]
}

export async function fetchDrawingRevision(id: string, signal?: AbortSignal): Promise<DrawingRevisionRecord> {
  const value = await getJson(`/drawings/${encodeURIComponent(id)}`, signal)
  if (!isDrawingRevisionRecord(value)) throw new Error('The Drawings API returned an invalid revision.')
  return value
}

export async function createDrawingRevision(input: {
  projectId: string; stage: string; firstVersion?: boolean; changeScope: string; changeReason: string
  changeSummary: string; feedbackOrChangeRequest: string; affectedPagesOrAreas: string
  files: Array<{ file: File; role: string }>
}): Promise<DrawingRevisionRecord> {
  const form = new FormData()
  form.append('projectId', input.projectId)
  form.append('stage', input.stage)
  form.append('changeScope', input.firstVersion ? 'FullSet' : input.changeScope)
  form.append('changeReason', input.firstVersion ? 'Other' : input.changeReason)
  if (input.firstVersion) {
    form.append('firstVersion', 'true')
  } else {
    form.append('changeSummary', input.changeSummary)
    form.append('feedbackOrChangeRequest', input.feedbackOrChangeRequest)
    form.append('affectedPagesOrAreas', input.affectedPagesOrAreas)
  }
  input.files.forEach(({ file, role }) => {
    form.append('files', file)
    form.append('fileRoles', role)
  })
  const token = await fetchRequestAntiforgeryToken()
  const response = await fetch(`${API_BASE_URL}/drawings`, {
    method: 'POST',
    headers: { RequestVerificationToken: token },
    body: form,
  })
  if (!response.ok) throw new Error((await getApiErrorMessages(response)).join(' '))
  const value = await response.json()
  if (!isDrawingRevisionRecord(value)) throw new Error('The Drawings API returned an invalid new revision.')
  return value
}

export async function openDrawingFile(revisionId: string, fileId: string, fileName: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/drawings/${encodeURIComponent(revisionId)}/files/${encodeURIComponent(fileId)}/download`)
  if (!response.ok) throw new Error((await getApiErrorMessages(response)).join(' '))
  const objectUrl = URL.createObjectURL(await response.blob())
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}

function isProductionOrderRecord(value: unknown): value is ProductionOrderRecord {
  return isRecord(value) && typeof value.id === 'string' && typeof value.projectId === 'string' &&
    typeof value.projectNumber === 'string' && typeof value.orderNumber === 'string' &&
    typeof value.status === 'string' && Array.isArray(value.workshops) &&
    (value.drawingAdoptions === undefined || Array.isArray(value.drawingAdoptions))
}

export async function fetchProductionOrders(projectId?: string, signal?: AbortSignal): Promise<ProductionOrderRecord[]> {
  const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''
  const value = await getJson(`/production/orders${query}`, signal)
  if (!Array.isArray(value) || !value.every(isProductionOrderRecord)) throw new Error('The Production API returned an invalid response.')
  return value
}

export async function fetchProductionOrder(id: string, signal?: AbortSignal): Promise<ProductionOrderRecord> {
  const value = await getJson(`/production/orders/${encodeURIComponent(id)}`, signal)
  if (!isProductionOrderRecord(value)) throw new Error('The Production API returned an invalid order.')
  return value
}

export async function fetchWorkshopAssignees(projectId: string, orderId: string, signal?: AbortSignal): Promise<{ id: string; name: string }[]> {
  const path = `/projects/${encodeURIComponent(projectId)}/production/${encodeURIComponent(orderId)}/assignees`
  const value = await getJson(path, signal)
  if (!Array.isArray(value) || !value.every(item => isRecord(item) && typeof item.id === 'string' && typeof item.name === 'string'))
    throw new Error('The Production API returned invalid workshop assignees.')
  return value as { id: string; name: string }[]
}

export async function createProject(request: CreateProjectRequest): Promise<Response> {
  const response = await fetch(`${API_BASE_URL}/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })
  if (response.ok) window.dispatchEvent(new Event(RECORD_COUNTS_CHANGED_EVENT))
  return response
}

export async function createStore(request: CreateStoreRequest): Promise<Response> {
  const response = await fetch(`${API_BASE_URL}/stores`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })
  if (response.ok) window.dispatchEvent(new Event(RECORD_COUNTS_CHANGED_EVENT))
  return response
}

export async function updateStoreIdentity(id: string, request: UpdateStoreIdentityRequest): Promise<Response> {
  const response = await fetch(`${API_BASE_URL}/stores/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })
  if (response.ok) window.dispatchEvent(new Event(RECORD_COUNTS_CHANGED_EVENT))
  return response
}

export async function fetchCurrentIdentityUser(): Promise<IdentityUser | null> {
  const response = await fetch(`${API_BASE_URL}/identity/me`)
  if (response.status === 401) {
    return null
  }
  if (!response.ok) {
    throw new Error((await getApiErrorMessages(response)).join(' '))
  }

  return response.json() as Promise<IdentityUser>
}

export async function loginIdentity(
  email: string,
  password: string,
): Promise<IdentityUser> {
  const response = await fetch(`${API_BASE_URL}/identity/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!response.ok) {
    throw new Error(
      response.status === 401
        ? 'Email or password is incorrect.'
        : (await getApiErrorMessages(response)).join(' '),
    )
  }

  return response.json() as Promise<IdentityUser>
}

export async function logoutIdentity(): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/identity/logout`, { method: 'POST' })
  if (!response.ok && response.status !== 401) {
    throw new Error((await getApiErrorMessages(response)).join(' '))
  }
}

export async function fetchIdentityUsers(
  signal?: AbortSignal,
): Promise<IdentityUser[]> {
  return identityRequest('/identity/users', { signal })
}

export async function fetchSystemRoles(
  signal?: AbortSignal,
): Promise<SystemRole[]> {
  return identityRequest('/identity/roles', { signal })
}

export function fetchMilestonePermissions(signal?: AbortSignal): Promise<{ code: string; name: string }[]> {
  return identityRequest('/identity/milestone-permissions', { signal })
}

export async function fetchJobPositions(
  signal?: AbortSignal,
): Promise<JobPosition[]> {
  return identityRequest('/identity/job-positions', { signal })
}

export async function createIdentityUser(
  request: CreateIdentityUserRequest,
): Promise<IdentityUser> {
  const user = await identityRequest<IdentityUser>('/identity/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })
  window.dispatchEvent(new Event(RECORD_COUNTS_CHANGED_EVENT))
  return user
}

export async function updateIdentityUser(
  userId: string,
  request: UpdateIdentityUserRequest,
): Promise<IdentityUser> {
  return identityRequest(`/identity/users/${userId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })
}

async function identityRequest<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, init)
  if (!response.ok) {
    throw new Error((await getApiErrorMessages(response)).join(' '))
  }

  return response.json() as Promise<T>
}

export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unexpected error occurred.'
}

export async function getApiErrorMessages(response: Response): Promise<string[]> {
  let responseBody: unknown
  try {
    responseBody = await response.json()
  } catch {
    return [`Request failed with status ${response.status}.`]
  }

  if (!isRecord(responseBody)) {
    return [`Request failed with status ${response.status}.`]
  }

  const errorsEntry = Object.entries(responseBody).find(
    ([key]) => key.toLowerCase() === 'errors',
  )

  if (errorsEntry !== undefined && isRecord(errorsEntry[1])) {
    const messages = Object.entries(errorsEntry[1]).flatMap(([field, errors]) => {
      const fieldErrors = Array.isArray(errors)
        ? errors
        : typeof errors === 'string'
          ? [errors]
          : []

      return fieldErrors
        .filter((message): message is string => typeof message === 'string')
        .map((message) => `${humanizeFieldName(field)}: ${message}`)
    })

    if (messages.length > 0) {
      return messages
    }
  }

  const detail = Object.entries(responseBody).find(
    ([key, value]) => key.toLowerCase() === 'detail' && typeof value === 'string',
  )
  if (detail !== undefined && typeof detail[1] === 'string') {
    return [detail[1]]
  }

  const title = Object.entries(responseBody).find(
    ([key, value]) => key.toLowerCase() === 'title' && typeof value === 'string',
  )
  if (title !== undefined && typeof title[1] === 'string') {
    return [title[1]]
  }

  return [`Request failed with status ${response.status}.`]
}

function humanizeFieldName(field: string): string {
  const labels: Record<string, string> = {
    brandId: 'Brand',
    mallId: 'Mall',
    storeId: 'Store',
    projectNumber: 'Project number',
    projectNature: 'Project nature',
    projectCategory: 'Project category',
    openingDate: 'Opening date',
    createdByUserId: 'Created by user',
    brandPaymentPercentage: 'Brand payment share',
    mallPaymentPercentage: 'Mall payment share',
    counterType: 'Counter type',
    hasIntegratedBeautyRoom: 'Integrated beauty room',
    hasExistingCounter: 'Existing counter',
    existingCounterLocationRelation: 'Existing counter location',
    responsibleDesignerId: 'Responsible designer',
  }
  const normalized = `${field.charAt(0).toLowerCase()}${field.slice(1)}`

  return labels[normalized] ?? normalized.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())
}

export async function fetchRegister(projectId?: string, signal?: AbortSignal): Promise<RegisterProject[]> {
  const data = await getJson('/projects/register' + (projectId ? '?projectId=' + encodeURIComponent(projectId) : ''), signal)
  if (!Array.isArray(data) || !data.every(item => isRecord(item) && typeof item.id === 'string' &&
    typeof item.projectNumber === 'string' && Array.isArray(item.currentDrawings)))
    throw new Error('Could not load project and drawing information.')
  return data as RegisterProject[]
}

export async function postRecord(path: string, data: object): Promise<{ id: string }> {
  const headers: Record<string, string> = { RequestVerificationToken: await fetchRequestAntiforgeryToken() }
  const multipart = data instanceof FormData
  if (!multipart) headers['Content-Type'] = 'application/json'
  const response = await fetch(API_BASE_URL + path, {
    method: 'POST',
    headers,
    body: multipart ? data : JSON.stringify(data),
  })
  if (!response.ok) throw new Error((await getApiErrorMessages(response)).join(' '))
  const record = await response.json()
  window.dispatchEvent(new Event(RECORD_COUNTS_CHANGED_EVENT))
  return record
}

export async function uploadWorkshopPhoto(path: string, file: File, updatedAt: string): Promise<void> {
  const form = new FormData()
  form.append('file', file)
  form.append('updatedAt', updatedAt)
  const response = await fetch(API_BASE_URL + path, {
    method: 'POST',
    headers: { RequestVerificationToken: await fetchRequestAntiforgeryToken() },
    body: form,
  })
  if (!response.ok) throw new Error((await getApiErrorMessages(response)).join(' '))
}
