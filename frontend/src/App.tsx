import { useEffect, useRef, useState, type FormEvent } from 'react'

const API_BASE_URL = '/api'
const DEVELOPMENT_SEED_USER_ID = 'a5000000-0000-4000-8000-000000000001'

type InitialStoreStatus = 0 | 1
type ProjectNatureValue = 0 | 1
type ProjectCategoryValue = 0 | 1
type CounterTypeValue = 0 | 1 | 2 | 3
type ExistingCounterLocationRelationValue = 0 | 1

type Store = {
  id: string
  brandId: string
  brandName: string
  mallId: string
  mallName: string
  status: number
}

type CreateStoreRequest = {
  brandId: string
  mallId: string
  status: InitialStoreStatus
}

type Project = {
  id: string
  projectNumber: string
  storeId: string
  projectNature: number
  projectCategory: number
  openingDate: string
  brandNameSnapshot: string
  mallNameSnapshot: string
  brandPaymentPercentage: number
  mallPaymentPercentage: number
  status: number
}

type CreateProjectRequest = {
  projectNumber: string
  storeId: string
  projectNature: ProjectNatureValue
  projectCategory: ProjectCategoryValue
  openingDate: string
  brandNameSnapshot: string
  mallNameSnapshot: string
  createdByUserId: string
  brandPaymentPercentage: number
  mallPaymentPercentage: number
  mallContactName?: string
  mallContactPhone?: string
  counterType?: CounterTypeValue
  hasIntegratedBeautyRoom?: boolean
  requiresTemporaryCounter: boolean
  temporaryCounterNotes?: string
  hasExistingCounter: boolean
  existingCounterLocationRelation?: ExistingCounterLocationRelationValue
  requiresExistingCounterRemoval: boolean
  existingCounterRemovalReason?: string
  initialArea?: number
  measuredArea?: number
  floor?: string
  shopNumber?: string
  initialRequirements?: string
  responsibleDesignerId?: string
  brandContactName?: string
  brandContactPosition?: string
  brandContactPhone?: string
  brandContactEmail?: string
  mallContactPosition?: string
  mallContactEmail?: string
}

type ProjectFormState = {
  projectNumber: string
  storeId: string
  projectNature: string
  projectCategory: string
  openingDate: string
  brandPaymentPercentage: string
  mallPaymentPercentage: string
  counterType: string
  hasIntegratedBeautyRoom: string
  requiresTemporaryCounter: string
  temporaryCounterNotes: string
  hasExistingCounter: string
  existingCounterLocationRelation: string
  requiresExistingCounterRemoval: string
  existingCounterRemovalReason: string
  initialArea: string
  measuredArea: string
  floor: string
  shopNumber: string
  initialRequirements: string
  responsibleDesignerId: string
  brandContactName: string
  brandContactPosition: string
  brandContactPhone: string
  brandContactEmail: string
  mallContactName: string
  mallContactPosition: string
  mallContactPhone: string
  mallContactEmail: string
}

const emptyProjectForm: ProjectFormState = {
  projectNumber: '',
  storeId: '',
  projectNature: '',
  projectCategory: '',
  openingDate: '',
  brandPaymentPercentage: '',
  mallPaymentPercentage: '',
  counterType: '',
  hasIntegratedBeautyRoom: '',
  requiresTemporaryCounter: 'false',
  temporaryCounterNotes: '',
  hasExistingCounter: '',
  existingCounterLocationRelation: '',
  requiresExistingCounterRemoval: 'false',
  existingCounterRemovalReason: '',
  initialArea: '',
  measuredArea: '',
  floor: '',
  shopNumber: '',
  initialRequirements: '',
  responsibleDesignerId: '',
  brandContactName: '',
  brandContactPosition: '',
  brandContactPhone: '',
  brandContactEmail: '',
  mallContactName: '',
  mallContactPosition: '',
  mallContactPhone: '',
  mallContactEmail: '',
}

const statusLabels: Record<number, string> = {
  0: 'Pre-opening',
  1: 'Open',
  2: 'Closed',
}

const projectNatureLabels = ['New', 'Renovation']
const projectCategoryLabels = ['Permanent counter', 'Independent beauty room']
const counterTypeLabels = ['Full island', 'Half island', 'Combined counter', 'Wall counter']
const existingCounterLocationRelationLabels = ['Same location', 'Relocated']
const projectStatusLabels = ['Active', 'Paused', 'Cancelled', 'Completed']
const counterTypeValues: Record<string, CounterTypeValue> = {
  '0': 0,
  '1': 1,
  '2': 2,
  '3': 3,
}
const existingCounterLocationRelationValues: Record<
  string,
  ExistingCounterLocationRelationValue
> = {
  '0': 0,
  '1': 1,
}

const validationFieldLabels: Record<string, string> = {
  brandId: 'Brand ID',
  BrandId: 'Brand ID',
  mallId: 'Mall ID',
  MallId: 'Mall ID',
  status: 'Status',
  Status: 'Status',
  projectNumber: 'Project number',
  ProjectNumber: 'Project number',
  storeId: 'Store',
  StoreId: 'Store',
  projectNature: 'Project nature',
  ProjectNature: 'Project nature',
  projectCategory: 'Project category',
  ProjectCategory: 'Project category',
  openingDate: 'Opening date',
  OpeningDate: 'Opening date',
  brandNameSnapshot: 'Brand name',
  BrandNameSnapshot: 'Brand name',
  mallNameSnapshot: 'Mall name',
  MallNameSnapshot: 'Mall name',
  createdByUserId: 'Created by user',
  CreatedByUserId: 'Created by user',
  brandPaymentPercentage: 'Brand payment percentage',
  BrandPaymentPercentage: 'Brand payment percentage',
  mallPaymentPercentage: 'Mall payment percentage',
  MallPaymentPercentage: 'Mall payment percentage',
  counterType: 'Counter type',
  CounterType: 'Counter type',
  hasIntegratedBeautyRoom: 'Integrated beauty room',
  HasIntegratedBeautyRoom: 'Integrated beauty room',
  hasExistingCounter: 'Existing counter',
  HasExistingCounter: 'Existing counter',
  existingCounterLocationRelation: 'Existing counter location',
  ExistingCounterLocationRelation: 'Existing counter location',
  request: 'Request',
}

function isStore(value: unknown): value is Store {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'brandId' in value &&
    typeof value.brandId === 'string' &&
    'brandName' in value &&
    typeof value.brandName === 'string' &&
    'mallId' in value &&
    typeof value.mallId === 'string' &&
    'mallName' in value &&
    typeof value.mallName === 'string' &&
    'status' in value &&
    typeof value.status === 'number'
  )
}

function isProject(value: unknown): value is Project {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'projectNumber' in value &&
    typeof value.projectNumber === 'string' &&
    'storeId' in value &&
    typeof value.storeId === 'string' &&
    'projectNature' in value &&
    typeof value.projectNature === 'number' &&
    'projectCategory' in value &&
    typeof value.projectCategory === 'number' &&
    'openingDate' in value &&
    typeof value.openingDate === 'string' &&
    'brandNameSnapshot' in value &&
    typeof value.brandNameSnapshot === 'string' &&
    'mallNameSnapshot' in value &&
    typeof value.mallNameSnapshot === 'string' &&
    'brandPaymentPercentage' in value &&
    typeof value.brandPaymentPercentage === 'number' &&
    'mallPaymentPercentage' in value &&
    typeof value.mallPaymentPercentage === 'number' &&
    'status' in value &&
    typeof value.status === 'number'
  )
}

function parseStores(value: unknown): Store[] {
  if (!Array.isArray(value)) {
    throw new Error('The stores API returned an invalid response.')
  }

  const stores: Store[] = []
  for (const item of value) {
    if (!isStore(item)) {
      throw new Error('The stores API returned an invalid store.')
    }

    stores.push(item)
  }

  return stores
}

async function fetchStores(signal?: AbortSignal): Promise<Store[]> {
  const response = await fetch(`${API_BASE_URL}/stores`, { signal })
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}.`)
  }

  return parseStores(await response.json())
}

function parseProjects(value: unknown): Project[] {
  if (!Array.isArray(value)) {
    throw new Error('The projects API returned an invalid response.')
  }

  const projects: Project[] = []
  for (const item of value) {
    if (!isProject(item)) {
      throw new Error('The projects API returned an invalid project.')
    }

    projects.push(item)
  }

  return projects
}

async function fetchProjects(signal?: AbortSignal): Promise<Project[]> {
  const response = await fetch(`${API_BASE_URL}/projects`, { signal })
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}.`)
  }

  return parseProjects(await response.json())
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred.'
}

async function getApiErrorMessages(response: Response): Promise<string[]> {
  let responseBody: unknown
  try {
    responseBody = await response.json()
  } catch {
    return [`Request failed with status ${response.status}.`]
  }

  if (typeof responseBody !== 'object' || responseBody === null) {
    return [`Request failed with status ${response.status}.`]
  }

  const errorsEntry = Object.entries(responseBody).find(
    ([key, value]) => key.toLowerCase() === 'errors' && typeof value === 'object' && value !== null,
  )

  if (errorsEntry !== undefined) {
    const messages = Object.entries(errorsEntry[1]).flatMap(([field, fieldErrors]) => {
      const fieldMessages = Array.isArray(fieldErrors)
        ? fieldErrors
        : typeof fieldErrors === 'string'
          ? [fieldErrors]
          : []
      const label =
        validationFieldLabels[field] ??
        validationFieldLabels[`${field.charAt(0).toLowerCase()}${field.slice(1)}`] ??
        field

      return fieldMessages
        .filter((message): message is string => typeof message === 'string')
        .map((message) => `${label}: ${message}`)
    })

    if (messages.length > 0) {
      return messages
    }
  }

  if ('detail' in responseBody && typeof responseBody.detail === 'string') {
    return [responseBody.detail]
  }

  if ('title' in responseBody && typeof responseBody.title === 'string') {
    return [responseBody.title]
  }

  return [`Request failed with status ${response.status}.`]
}

function App() {
  const storesRequestId = useRef(0)
  const projectsRequestId = useRef(0)
  const [stores, setStores] = useState<Store[] | null>(null)
  const [storesError, setStoresError] = useState<string | null>(null)
  const [isLoadingStores, setIsLoadingStores] = useState(true)
  const [isRefreshingStores, setIsRefreshingStores] = useState(false)
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [projectsError, setProjectsError] = useState<string | null>(null)
  const [isLoadingProjects, setIsLoadingProjects] = useState(true)
  const [isRefreshingProjects, setIsRefreshingProjects] = useState(false)
  const [brandId, setBrandId] = useState('')
  const [mallId, setMallId] = useState('')
  const [status, setStatus] = useState<InitialStoreStatus>(0)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [createErrors, setCreateErrors] = useState<string[]>([])
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [projectForm, setProjectForm] = useState<ProjectFormState>(emptyProjectForm)
  const [isCreatingProject, setIsCreatingProject] = useState(false)
  const [projectCreateErrors, setProjectCreateErrors] = useState<string[]>([])
  const [projectSuccessMessage, setProjectSuccessMessage] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const requestId = ++storesRequestId.current

    async function loadInitialStores() {
      try {
        const loadedStores = await fetchStores(controller.signal)
        if (requestId === storesRequestId.current) {
          setStores(loadedStores)
          setStoresError(null)
        }
      } catch (loadError: unknown) {
        if (controller.signal.aborted || requestId !== storesRequestId.current) {
          return
        }

        setStoresError(getErrorMessage(loadError))
      } finally {
        if (!controller.signal.aborted && requestId === storesRequestId.current) {
          setIsLoadingStores(false)
        }
      }
    }

    void loadInitialStores()
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const requestId = ++projectsRequestId.current

    async function loadInitialProjects() {
      try {
        const loadedProjects = await fetchProjects(controller.signal)
        if (requestId === projectsRequestId.current) {
          setProjects(loadedProjects)
          setProjectsError(null)
        }
      } catch (loadError: unknown) {
        if (controller.signal.aborted || requestId !== projectsRequestId.current) {
          return
        }

        setProjectsError(getErrorMessage(loadError))
      } finally {
        if (!controller.signal.aborted && requestId === projectsRequestId.current) {
          setIsLoadingProjects(false)
        }
      }
    }

    void loadInitialProjects()
    return () => controller.abort()
  }, [])

  async function refreshStores() {
    const requestId = ++storesRequestId.current
    setIsRefreshingStores(true)
    try {
      const refreshedStores = await fetchStores()
      if (requestId === storesRequestId.current) {
        setStores(refreshedStores)
        setStoresError(null)
      }
    } catch (loadError: unknown) {
      if (requestId === storesRequestId.current) {
        setStoresError(getErrorMessage(loadError))
      }
    } finally {
      if (requestId === storesRequestId.current) {
        setIsLoadingStores(false)
        setIsRefreshingStores(false)
      }
    }
  }

  async function refreshProjects() {
    const requestId = ++projectsRequestId.current
    setIsRefreshingProjects(true)
    try {
      const refreshedProjects = await fetchProjects()
      if (requestId === projectsRequestId.current) {
        setProjects(refreshedProjects)
        setProjectsError(null)
      }
    } catch (loadError: unknown) {
      if (requestId === projectsRequestId.current) {
        setProjectsError(getErrorMessage(loadError))
      }
    } finally {
      if (requestId === projectsRequestId.current) {
        setIsLoadingProjects(false)
        setIsRefreshingProjects(false)
      }
    }
  }

  function updateProjectField<K extends keyof ProjectFormState>(
    field: K,
    value: ProjectFormState[K],
  ) {
    setProjectForm((current) => ({ ...current, [field]: value }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) {
      return
    }

    setIsSubmitting(true)
    setCreateErrors([])
    setSuccessMessage(null)

    const request: CreateStoreRequest = {
      brandId: brandId.trim(),
      mallId: mallId.trim(),
      status,
    }

    try {
      const response = await fetch(`${API_BASE_URL}/stores`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
      })

      if (!response.ok) {
        setCreateErrors(await getApiErrorMessages(response))
        return
      }

      setSuccessMessage('Store created successfully.')
      setBrandId('')
      setMallId('')
      await refreshStores()
    } catch (submitError: unknown) {
      setCreateErrors([getErrorMessage(submitError)])
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleProjectSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isCreatingProject) {
      return
    }

    setIsCreatingProject(true)
    setProjectCreateErrors([])
    setProjectSuccessMessage(null)

    const selectedStore = stores?.find((store) => store.id === projectForm.storeId)
    const brandPaymentPercentage = Number(projectForm.brandPaymentPercentage)
    const mallPaymentPercentage = Number(projectForm.mallPaymentPercentage)
    const projectNumber = projectForm.projectNumber.trim()
    const category: ProjectCategoryValue = projectForm.projectCategory === '1' ? 1 : 0
    const isPermanentCounter = category === 0
    const hasExistingCounter = projectForm.hasExistingCounter === 'true'
    const validationErrors: string[] = []

    if (projectNumber.length === 0) {
      validationErrors.push('Project number: A non-empty value is required.')
    }
    if (
      !Number.isFinite(brandPaymentPercentage) ||
      !Number.isFinite(mallPaymentPercentage) ||
      brandPaymentPercentage < 0 ||
      brandPaymentPercentage > 100 ||
      mallPaymentPercentage < 0 ||
      mallPaymentPercentage > 100 ||
      Math.abs(brandPaymentPercentage + mallPaymentPercentage - 100) > 1e-9
    ) {
      validationErrors.push(
        'Payment percentages: Each must be between 0 and 100 and together total 100%.',
      )
    }
    if (isPermanentCounter && projectForm.counterType === '') {
      validationErrors.push('Counter type: A permanent counter requires a counter type.')
    }
    if (
      projectForm.hasIntegratedBeautyRoom === 'true' &&
      (!isPermanentCounter || projectForm.counterType !== '3')
    ) {
      validationErrors.push('Integrated beauty room: Only wall counters can have one.')
    }
    if (
      !isPermanentCounter &&
      (projectForm.requiresTemporaryCounter === 'true' ||
        projectForm.temporaryCounterNotes.trim() !== '')
    ) {
      validationErrors.push(
        'Temporary counter: This configuration only applies to permanent counters.',
      )
    }
    if (
      hasExistingCounter &&
      projectForm.existingCounterLocationRelation === ''
    ) {
      validationErrors.push(
        'Existing counter location: Select a relation when an existing counter is present.',
      )
    }
    if (
      !hasExistingCounter &&
      (projectForm.existingCounterLocationRelation !== '' ||
        projectForm.requiresExistingCounterRemoval === 'true' ||
        projectForm.existingCounterRemovalReason.trim() !== '')
    ) {
      validationErrors.push(
        'Existing counter details: These only apply when an existing counter is present.',
      )
    }

    if (validationErrors.length > 0) {
      setProjectCreateErrors(validationErrors)
      setIsCreatingProject(false)
      return
    }
    if (selectedStore === undefined) {
      setProjectCreateErrors(['Store: Select an available store.'])
      setIsCreatingProject(false)
      return
    }

    const optionalText = (value: string) => value.trim() || undefined
    const optionalNumber = (value: string) =>
      value === '' ? undefined : Number(value)
    const request: CreateProjectRequest = {
      projectNumber,
      storeId: selectedStore.id,
      projectNature: projectForm.projectNature === '1' ? 1 : 0,
      projectCategory: category,
      openingDate: projectForm.openingDate,
      brandNameSnapshot: selectedStore.brandName,
      mallNameSnapshot: selectedStore.mallName,
      createdByUserId: DEVELOPMENT_SEED_USER_ID,
      brandPaymentPercentage,
      mallPaymentPercentage,
      requiresTemporaryCounter:
        isPermanentCounter && projectForm.requiresTemporaryCounter === 'true',
      hasExistingCounter,
      requiresExistingCounterRemoval:
        hasExistingCounter &&
        projectForm.requiresExistingCounterRemoval === 'true',
      ...(isPermanentCounter && counterTypeValues[projectForm.counterType] !== undefined
        ? { counterType: counterTypeValues[projectForm.counterType] }
        : {}),
      ...(isPermanentCounter && projectForm.hasIntegratedBeautyRoom !== ''
        ? { hasIntegratedBeautyRoom: projectForm.hasIntegratedBeautyRoom === 'true' }
        : {}),
      ...(isPermanentCounter
        ? { temporaryCounterNotes: optionalText(projectForm.temporaryCounterNotes) }
        : {}),
      ...(hasExistingCounter &&
      existingCounterLocationRelationValues[projectForm.existingCounterLocationRelation] !== undefined
        ? {
            existingCounterLocationRelation:
              existingCounterLocationRelationValues[projectForm.existingCounterLocationRelation],
          }
        : {}),
      ...(hasExistingCounter
        ? { existingCounterRemovalReason: optionalText(projectForm.existingCounterRemovalReason) }
        : {}),
      ...(optionalNumber(projectForm.initialArea) !== undefined
        ? { initialArea: optionalNumber(projectForm.initialArea) }
        : {}),
      ...(optionalNumber(projectForm.measuredArea) !== undefined
        ? { measuredArea: optionalNumber(projectForm.measuredArea) }
        : {}),
      ...(optionalText(projectForm.floor) !== undefined
        ? { floor: optionalText(projectForm.floor) }
        : {}),
      ...(optionalText(projectForm.shopNumber) !== undefined
        ? { shopNumber: optionalText(projectForm.shopNumber) }
        : {}),
      ...(optionalText(projectForm.initialRequirements) !== undefined
        ? { initialRequirements: optionalText(projectForm.initialRequirements) }
        : {}),
      ...(optionalText(projectForm.responsibleDesignerId) !== undefined
        ? { responsibleDesignerId: optionalText(projectForm.responsibleDesignerId) }
        : {}),
      ...(optionalText(projectForm.brandContactName) !== undefined
        ? { brandContactName: optionalText(projectForm.brandContactName) }
        : {}),
      ...(optionalText(projectForm.brandContactPosition) !== undefined
        ? { brandContactPosition: optionalText(projectForm.brandContactPosition) }
        : {}),
      ...(optionalText(projectForm.brandContactPhone) !== undefined
        ? { brandContactPhone: optionalText(projectForm.brandContactPhone) }
        : {}),
      ...(optionalText(projectForm.brandContactEmail) !== undefined
        ? { brandContactEmail: optionalText(projectForm.brandContactEmail) }
        : {}),
      ...(optionalText(projectForm.mallContactName) !== undefined
        ? { mallContactName: optionalText(projectForm.mallContactName) }
        : {}),
      ...(optionalText(projectForm.mallContactPosition) !== undefined
        ? { mallContactPosition: optionalText(projectForm.mallContactPosition) }
        : {}),
      ...(optionalText(projectForm.mallContactPhone) !== undefined
        ? { mallContactPhone: optionalText(projectForm.mallContactPhone) }
        : {}),
      ...(optionalText(projectForm.mallContactEmail) !== undefined
        ? { mallContactEmail: optionalText(projectForm.mallContactEmail) }
        : {}),
    }

    try {
      const response = await fetch(`${API_BASE_URL}/projects`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
      })

      if (!response.ok) {
        setProjectCreateErrors(await getApiErrorMessages(response))
        return
      }

      setProjectSuccessMessage('Project created successfully.')
      setProjectForm(emptyProjectForm)
      await refreshProjects()
    } catch (submitError: unknown) {
      setProjectCreateErrors([getErrorMessage(submitError)])
    } finally {
      setIsCreatingProject(false)
    }
  }

  const selectedProjectStore = stores?.find((store) => store.id === projectForm.storeId)
  const isPermanentCounterSelected = projectForm.projectCategory === '0'
  const hasExistingCounterSelected = projectForm.hasExistingCounter === 'true'

  return (
    <main className="page">
      <div className="content">
        <header className="page-header">
          <p className="brand">ProjectNest</p>
          <h1>Projects and stores</h1>
          <p className="subtitle">Create projects and manage store records.</p>
        </header>

        <section className="create-project" aria-labelledby="create-project-heading">
          <h2 id="create-project-heading">Create project</h2>
          <form onSubmit={handleProjectSubmit} aria-busy={isCreatingProject}>
            <div className="form-grid">
              <label className="form-field" htmlFor="project-number">
                <span>Project number</span>
                <input
                  id="project-number"
                  name="projectNumber"
                  value={projectForm.projectNumber}
                  onChange={(event) => updateProjectField('projectNumber', event.target.value)}
                  autoComplete="off"
                  required
                />
              </label>

              <label className="form-field" htmlFor="project-store">
                <span>Store</span>
                <select
                  id="project-store"
                  name="storeId"
                  value={projectForm.storeId}
                  onChange={(event) => updateProjectField('storeId', event.target.value)}
                  required
                  disabled={isLoadingStores || stores === null || stores.length === 0}
                >
                  <option value="">Select a store</option>
                  {stores?.map((store) => (
                    <option key={store.id} value={store.id}>
                      {store.brandName} - {store.mallName} ({store.id})
                    </option>
                  ))}
                </select>
              </label>

              <label className="form-field" htmlFor="project-nature">
                <span>Project nature</span>
                <select
                  id="project-nature"
                  name="projectNature"
                  value={projectForm.projectNature}
                  onChange={(event) => updateProjectField('projectNature', event.target.value)}
                  required
                >
                  <option value="">Select a nature</option>
                  {projectNatureLabels.map((label, value) => (
                    <option key={label} value={value}>{label}</option>
                  ))}
                </select>
              </label>

              <label className="form-field" htmlFor="project-category">
                <span>Project category</span>
                <select
                  id="project-category"
                  name="projectCategory"
                  value={projectForm.projectCategory}
                  onChange={(event) => {
                    const value = event.target.value
                    if (value === '1') {
                      setProjectForm((current) => ({
                        ...current,
                        projectCategory: value,
                        counterType: '',
                        hasIntegratedBeautyRoom: '',
                        requiresTemporaryCounter: 'false',
                        temporaryCounterNotes: '',
                      }))
                    } else {
                      updateProjectField('projectCategory', value)
                    }
                  }}
                  required
                >
                  <option value="">Select a category</option>
                  {projectCategoryLabels.map((label, value) => (
                    <option key={label} value={value}>{label}</option>
                  ))}
                </select>
              </label>

              <label className="form-field" htmlFor="opening-date">
                <span>Opening date</span>
                <input
                  id="opening-date"
                  name="openingDate"
                  type="date"
                  value={projectForm.openingDate}
                  onChange={(event) => updateProjectField('openingDate', event.target.value)}
                  required
                />
              </label>

              <label className="form-field" htmlFor="brand-payment">
                <span>Brand payment (%)</span>
                <input
                  id="brand-payment"
                  name="brandPaymentPercentage"
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  value={projectForm.brandPaymentPercentage}
                  onChange={(event) => updateProjectField('brandPaymentPercentage', event.target.value)}
                  required
                />
              </label>

              <label className="form-field" htmlFor="mall-payment">
                <span>Mall payment (%)</span>
                <input
                  id="mall-payment"
                  name="mallPaymentPercentage"
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  value={projectForm.mallPaymentPercentage}
                  onChange={(event) => updateProjectField('mallPaymentPercentage', event.target.value)}
                  required
                />
              </label>
            </div>

            {selectedProjectStore !== undefined && (
              <p className="selection-summary" role="status">
                Brand: {selectedProjectStore.brandName} · Mall: {selectedProjectStore.mallName}
              </p>
            )}

            {isPermanentCounterSelected && (
              <fieldset className="conditional-fields">
                <legend>Permanent counter</legend>
                <div className="form-grid">
                  <label className="form-field" htmlFor="counter-type">
                    <span>Counter type</span>
                    <select
                      id="counter-type"
                      name="counterType"
                      value={projectForm.counterType}
                      onChange={(event) => updateProjectField('counterType', event.target.value)}
                      required
                    >
                      <option value="">Select a counter type</option>
                      {counterTypeLabels.map((label, value) => (
                        <option key={label} value={value}>{label}</option>
                      ))}
                    </select>
                  </label>

                  <label className="form-field" htmlFor="integrated-beauty-room">
                    <span>Integrated beauty room</span>
                    <select
                      id="integrated-beauty-room"
                      name="hasIntegratedBeautyRoom"
                      value={projectForm.hasIntegratedBeautyRoom}
                      onChange={(event) => updateProjectField('hasIntegratedBeautyRoom', event.target.value)}
                    >
                      <option value="">Not specified</option>
                      <option value="true">Yes</option>
                      <option value="false">No</option>
                    </select>
                  </label>

                  <label className="form-field" htmlFor="requires-temporary-counter">
                    <span>Requires temporary counter</span>
                    <select
                      id="requires-temporary-counter"
                      name="requiresTemporaryCounter"
                      value={projectForm.requiresTemporaryCounter}
                      onChange={(event) => updateProjectField('requiresTemporaryCounter', event.target.value)}
                    >
                      <option value="false">No</option>
                      <option value="true">Yes</option>
                    </select>
                  </label>

                  <label className="form-field" htmlFor="temporary-counter-notes">
                    <span>Temporary counter notes</span>
                    <input
                      id="temporary-counter-notes"
                      name="temporaryCounterNotes"
                      value={projectForm.temporaryCounterNotes}
                      onChange={(event) => updateProjectField('temporaryCounterNotes', event.target.value)}
                    />
                  </label>
                </div>
              </fieldset>
            )}

            <fieldset className="conditional-fields">
              <legend>Existing counter</legend>
              <div className="form-grid">
                <label className="form-field" htmlFor="has-existing-counter">
                  <span>Is there an existing counter?</span>
                  <select
                    id="has-existing-counter"
                    name="hasExistingCounter"
                    value={projectForm.hasExistingCounter}
                    onChange={(event) => {
                      const value = event.target.value
                      updateProjectField('hasExistingCounter', value)
                      if (value === 'false') {
                        setProjectForm((current) => ({
                          ...current,
                          hasExistingCounter: value,
                          existingCounterLocationRelation: '',
                          requiresExistingCounterRemoval: 'false',
                          existingCounterRemovalReason: '',
                        }))
                      }
                    }}
                    required
                  >
                    <option value="">Select yes or no</option>
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </select>
                </label>

                {hasExistingCounterSelected && (
                  <>
                    <label className="form-field" htmlFor="existing-counter-location">
                      <span>Existing counter location</span>
                      <select
                        id="existing-counter-location"
                        name="existingCounterLocationRelation"
                        value={projectForm.existingCounterLocationRelation}
                        onChange={(event) => updateProjectField('existingCounterLocationRelation', event.target.value)}
                        required
                      >
                        <option value="">Select a relation</option>
                        {existingCounterLocationRelationLabels.map((label, value) => (
                          <option key={label} value={value}>{label}</option>
                        ))}
                      </select>
                    </label>
                    <label className="form-field" htmlFor="requires-counter-removal">
                      <span>Requires existing counter removal</span>
                      <select
                        id="requires-counter-removal"
                        name="requiresExistingCounterRemoval"
                        value={projectForm.requiresExistingCounterRemoval}
                        onChange={(event) => updateProjectField('requiresExistingCounterRemoval', event.target.value)}
                      >
                        <option value="false">No</option>
                        <option value="true">Yes</option>
                      </select>
                    </label>
                    <label className="form-field" htmlFor="counter-removal-reason">
                      <span>Existing counter removal reason</span>
                      <input
                        id="counter-removal-reason"
                        name="existingCounterRemovalReason"
                        value={projectForm.existingCounterRemovalReason}
                        onChange={(event) => updateProjectField('existingCounterRemovalReason', event.target.value)}
                      />
                    </label>
                  </>
                )}
              </div>
            </fieldset>

            <details className="optional-fields">
              <summary>Optional project details and contacts</summary>
              <div className="form-grid">
                <label className="form-field" htmlFor="initial-area">
                  <span>Initial area</span>
                  <input id="initial-area" name="initialArea" type="number" step="any" value={projectForm.initialArea} onChange={(event) => updateProjectField('initialArea', event.target.value)} />
                </label>
                <label className="form-field" htmlFor="measured-area">
                  <span>Measured area</span>
                  <input id="measured-area" name="measuredArea" type="number" step="any" value={projectForm.measuredArea} onChange={(event) => updateProjectField('measuredArea', event.target.value)} />
                </label>
                <label className="form-field" htmlFor="project-floor">
                  <span>Floor</span>
                  <input id="project-floor" name="floor" value={projectForm.floor} onChange={(event) => updateProjectField('floor', event.target.value)} />
                </label>
                <label className="form-field" htmlFor="shop-number">
                  <span>Shop number</span>
                  <input id="shop-number" name="shopNumber" value={projectForm.shopNumber} onChange={(event) => updateProjectField('shopNumber', event.target.value)} />
                </label>
                <label className="form-field" htmlFor="initial-requirements">
                  <span>Initial requirements</span>
                  <textarea id="initial-requirements" name="initialRequirements" value={projectForm.initialRequirements} onChange={(event) => updateProjectField('initialRequirements', event.target.value)} />
                </label>
                <label className="form-field" htmlFor="responsible-designer-id">
                  <span>Responsible designer user ID</span>
                  <input id="responsible-designer-id" name="responsibleDesignerId" value={projectForm.responsibleDesignerId} onChange={(event) => updateProjectField('responsibleDesignerId', event.target.value)} />
                </label>
                <label className="form-field" htmlFor="brand-contact-name">
                  <span>Brand contact name</span>
                  <input id="brand-contact-name" name="brandContactName" value={projectForm.brandContactName} onChange={(event) => updateProjectField('brandContactName', event.target.value)} />
                </label>
                <label className="form-field" htmlFor="brand-contact-position">
                  <span>Brand contact position</span>
                  <input id="brand-contact-position" name="brandContactPosition" value={projectForm.brandContactPosition} onChange={(event) => updateProjectField('brandContactPosition', event.target.value)} />
                </label>
                <label className="form-field" htmlFor="brand-contact-phone">
                  <span>Brand contact phone</span>
                  <input id="brand-contact-phone" name="brandContactPhone" value={projectForm.brandContactPhone} onChange={(event) => updateProjectField('brandContactPhone', event.target.value)} />
                </label>
                <label className="form-field" htmlFor="brand-contact-email">
                  <span>Brand contact email</span>
                  <input id="brand-contact-email" name="brandContactEmail" value={projectForm.brandContactEmail} onChange={(event) => updateProjectField('brandContactEmail', event.target.value)} />
                </label>
                <label className="form-field" htmlFor="mall-contact-name">
                  <span>Mall contact name</span>
                  <input id="mall-contact-name" name="mallContactName" value={projectForm.mallContactName} onChange={(event) => updateProjectField('mallContactName', event.target.value)} />
                </label>
                <label className="form-field" htmlFor="mall-contact-position">
                  <span>Mall contact position</span>
                  <input id="mall-contact-position" name="mallContactPosition" value={projectForm.mallContactPosition} onChange={(event) => updateProjectField('mallContactPosition', event.target.value)} />
                </label>
                <label className="form-field" htmlFor="mall-contact-phone">
                  <span>Mall contact phone</span>
                  <input id="mall-contact-phone" name="mallContactPhone" value={projectForm.mallContactPhone} onChange={(event) => updateProjectField('mallContactPhone', event.target.value)} />
                </label>
                <label className="form-field" htmlFor="mall-contact-email">
                  <span>Mall contact email</span>
                  <input id="mall-contact-email" name="mallContactEmail" value={projectForm.mallContactEmail} onChange={(event) => updateProjectField('mallContactEmail', event.target.value)} />
                </label>
              </div>
            </details>

            {projectCreateErrors.length > 0 && (
              <div className="form-message error" role="alert">
                <p>Project could not be created:</p>
                <ul>
                  {projectCreateErrors.map((message, index) => (
                    <li key={`${message}-${index}`}>{message}</li>
                  ))}
                </ul>
              </div>
            )}
            {projectSuccessMessage !== null && (
              <p className="form-message success" role="status">
                {projectSuccessMessage}
              </p>
            )}

            <button type="submit" disabled={isCreatingProject || isLoadingStores || stores === null || stores.length === 0}>
              {isCreatingProject ? 'Creating...' : 'Create project'}
            </button>
          </form>
        </section>

        <section className="project-list" aria-labelledby="project-list-heading">
          <h2 id="project-list-heading">All projects</h2>
          {isLoadingProjects && (
            <p className="state" role="status">Loading projects...</p>
          )}
          {projectsError !== null && (
            <p className="state error" role="alert">Unable to load projects: {projectsError}</p>
          )}
          {isRefreshingProjects && (
            <p className="state" role="status">Refreshing project list...</p>
          )}
          {!isLoadingProjects && projectsError === null && projects?.length === 0 && (
            <p className="state">No projects found.</p>
          )}
          {projects !== null && projects.length > 0 && (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Project number</th>
                    <th scope="col">Brand / mall</th>
                    <th scope="col">Nature</th>
                    <th scope="col">Category</th>
                    <th scope="col">Opening date</th>
                    <th scope="col">Payment split</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((project) => (
                    <tr key={project.id}>
                      <td>
                        <strong>{project.projectNumber}</strong>
                        <br />
                        <code>{project.id}</code>
                      </td>
                      <td>{project.brandNameSnapshot} / {project.mallNameSnapshot}</td>
                      <td>{projectNatureLabels[project.projectNature] ?? `Unknown (${project.projectNature})`}</td>
                      <td>{projectCategoryLabels[project.projectCategory] ?? `Unknown (${project.projectCategory})`}</td>
                      <td>{project.openingDate}</td>
                      <td>{project.brandPaymentPercentage}% / {project.mallPaymentPercentage}%</td>
                      <td>{projectStatusLabels[project.status] ?? `Unknown (${project.status})`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="create-store" aria-labelledby="create-store-heading">
          <h2 id="create-store-heading">Create store</h2>
          <form onSubmit={handleSubmit} aria-busy={isSubmitting}>
            <div className="form-grid">
              <label className="form-field" htmlFor="brand-id">
                <span>Brand ID</span>
                <input
                  id="brand-id"
                  name="brandId"
                  type="text"
                  value={brandId}
                  onChange={(event) => setBrandId(event.target.value)}
                  placeholder="Brand UUID"
                  autoComplete="off"
                  required
                />
              </label>

              <label className="form-field" htmlFor="mall-id">
                <span>Mall ID</span>
                <input
                  id="mall-id"
                  name="mallId"
                  type="text"
                  value={mallId}
                  onChange={(event) => setMallId(event.target.value)}
                  placeholder="Mall UUID"
                  autoComplete="off"
                  required
                />
              </label>

              <label className="form-field" htmlFor="store-status">
                <span>Status</span>
                <select
                  id="store-status"
                  name="status"
                  value={status}
                  onChange={(event) =>
                    setStatus(event.target.value === '1' ? 1 : 0)
                  }
                >
                  <option value={0}>PreOpening</option>
                  <option value={1}>Open</option>
                </select>
              </label>
            </div>

            {createErrors.length > 0 && (
              <div className="form-message error" role="alert">
                <p>Store could not be created:</p>
                <ul>
                  {createErrors.map((message, index) => (
                    <li key={`${message}-${index}`}>{message}</li>
                  ))}
                </ul>
              </div>
            )}
            {successMessage !== null && (
              <p className="form-message success" role="status">
                {successMessage}
              </p>
            )}

            <button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Creating...' : 'Create store'}
            </button>
          </form>
        </section>

        <section className="store-list" aria-labelledby="store-list-heading">
          <h2 id="store-list-heading">All stores</h2>
          {isLoadingStores && (
            <p className="state" role="status">
              Loading stores...
            </p>
          )}
          {storesError !== null && (
            <p className="state error" role="alert">
              Unable to load stores: {storesError}
            </p>
          )}
          {isRefreshingStores && (
            <p className="state" role="status">
              Refreshing store list...
            </p>
          )}
          {!isLoadingStores && storesError === null && stores?.length === 0 && (
            <p className="state">No stores found.</p>
          )}
          {stores !== null && stores.length > 0 && (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Store ID</th>
                    <th scope="col">Brand ID</th>
                    <th scope="col">Mall ID</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {stores.map((store) => (
                    <tr key={store.id}>
                      <td>
                        <code>{store.id}</code>
                      </td>
                      <td>
                        <code>{store.brandId}</code>
                      </td>
                      <td>
                        <code>{store.mallId}</code>
                      </td>
                      <td>
                        <span className="status">
                          {statusLabels[store.status] ??
                            `Unknown (${store.status})`}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}

export default App
