import type {
  CreateProjectRequest,
  CreateIdentityUserRequest,
  CreateStoreRequest,
  IdentityUser,
  JobPosition,
  ProjectLifecycleTimeline,
  Project,
  Store,
  SystemRole,
  TimelineStoredFile,
  UpdateIdentityUserRequest,
} from '../types'

const API_BASE_URL = '/api'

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
    typeof value.status === 'string' &&
    typeof value.plannedDate === 'string' &&
    isNullableString(value.actualVisitDate) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    isNullableString(value.findings) &&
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
    typeof value.surveyType === 'string' &&
    typeof value.status === 'string' &&
    isNullableString(value.plannedSurveyDate) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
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

export async function fetchStores(signal?: AbortSignal): Promise<Store[]> {
  return parseStores(await getJson('/stores', signal))
}

export function createProject(request: CreateProjectRequest): Promise<Response> {
  return fetch(`${API_BASE_URL}/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })
}

export function createStore(request: CreateStoreRequest): Promise<Response> {
  return fetch(`${API_BASE_URL}/stores`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })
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

export async function fetchJobPositions(
  signal?: AbortSignal,
): Promise<JobPosition[]> {
  return identityRequest('/identity/job-positions', { signal })
}

export async function createIdentityUser(
  request: CreateIdentityUserRequest,
): Promise<IdentityUser> {
  return identityRequest('/identity/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })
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
