import type {
  CreateProjectRequest,
  CreateIdentityUserRequest,
  CreateStoreRequest,
  IdentityUser,
  JobPosition,
  Project,
  Store,
  SystemRole,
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
