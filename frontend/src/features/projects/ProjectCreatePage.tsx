import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  createStore,
  createProject,
  fetchProjectBrands,
  fetchProjectMalls,
  fetchStores,
  getApiErrorMessages,
  getErrorMessage,
} from '../../lib/api'
import type { CreateProjectRequest, ProjectBrandOption, ProjectMallOption, Store } from '../../types'

type ProjectForm = {
  brandId: string
  mallId: string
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

const initialForm: ProjectForm = {
  brandId: '',
  mallId: '',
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

const natures = ['New', 'Renovation']
const categories = ['Permanent counter', 'Independent beauty room']
const counterTypes = ['Full island', 'Half island', 'Combined counter', 'Wall counter']
const counterLocations = ['Same location', 'Relocated']
const counterTypeValues = [0, 1, 2, 3] as const
const counterLocationValues = [0, 1] as const

function optionalText(value: string): string | undefined {
  return value.trim() || undefined
}

function optionalNumber(value: string): number | undefined {
  return value === '' ? undefined : Number(value)
}

function Field({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}

export default function ProjectCreatePage() {
  const navigate = useNavigate()
  const [form, setForm] = useState(initialForm)
  const [stores, setStores] = useState<Store[] | null>(null)
  const [brands, setBrands] = useState<ProjectBrandOption[]>([])
  const [malls, setMalls] = useState<ProjectMallOption[]>([])
  const [storesError, setStoresError] = useState<string | null>(null)
  const [isLoadingStores, setIsLoadingStores] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [isCreateStoreOpen, setIsCreateStoreOpen] = useState(false)
  const [newStoreCode, setNewStoreCode] = useState('')
  const [newUnitNumber, setNewUnitNumber] = useState('')
  const [newStoreType, setNewStoreType] = useState<0 | 1>(0)
  const [isCreatingStore, setIsCreatingStore] = useState(false)
  const [createStoreErrors, setCreateStoreErrors] = useState<string[]>([])

  useEffect(() => {
    const controller = new AbortController()

    async function loadStores() {
      try {
        const [storeOptions, brandOptions, mallOptions] = await Promise.all([
          fetchStores(controller.signal),
          fetchProjectBrands(controller.signal),
          fetchProjectMalls(controller.signal),
        ])
        setStores(storeOptions)
        setBrands(brandOptions)
        setMalls(mallOptions)
        setStoresError(null)
      } catch (error: unknown) {
        if (!controller.signal.aborted) {
          setStoresError(getErrorMessage(error))
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingStores(false)
        }
      }
    }

    void loadStores()
    return () => controller.abort()
  }, [])

  function update<K extends keyof ProjectForm>(field: K, value: ProjectForm[K]) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) return

    setIsSubmitting(true)
    setErrors([])

    const store = stores?.find((candidate) => candidate.id === form.storeId)
    const category: 0 | 1 = form.projectCategory === '1' ? 1 : 0
    const isPermanentCounter = category === 0
    const hasExistingCounter = form.hasExistingCounter === 'true'
    const brandShare = Number(form.brandPaymentPercentage)
    const mallShare = Number(form.mallPaymentPercentage)
    const validationErrors: string[] = []

    if (
      !Number.isFinite(brandShare) ||
      !Number.isFinite(mallShare) ||
      brandShare < 0 ||
      brandShare > 100 ||
      mallShare < 0 ||
      mallShare > 100 ||
      Math.abs(brandShare + mallShare - 100) > 1e-9
    ) {
      validationErrors.push(
        'Payment shares: Each must be between 0 and 100 and together total 100%.',
      )
    }
    if (isPermanentCounter && form.counterType === '') {
      validationErrors.push('Counter type: A permanent counter requires a counter type.')
    }
    if (
      isPermanentCounter &&
      form.hasIntegratedBeautyRoom === 'true' &&
      form.counterType !== '3'
    ) {
      validationErrors.push('Integrated beauty room: Only wall counters can have one.')
    }
    if (
      hasExistingCounter &&
      form.existingCounterLocationRelation === ''
    ) {
      validationErrors.push(
        'Existing counter location: Select a relation when an existing counter is present.',
      )
    }

    if (validationErrors.length > 0) {
      setErrors(validationErrors)
      setIsSubmitting(false)
      return
    }
    if (store === undefined) {
      setErrors(['Store: Select an available store.'])
      setIsSubmitting(false)
      return
    }
    if (!store.storeCode || !store.unitNumber || store.storeType === null) {
      setErrors(['Store: Complete Store Code, Unit Number, and Store Type before creating a Project.'])
      setIsSubmitting(false)
      return
    }

    const request: CreateProjectRequest = {
      storeId: store.id,
      projectNature: form.projectNature === '1' ? 1 : 0,
      projectCategory: category,
      openingDate: form.openingDate,
      brandPaymentPercentage: brandShare,
      mallPaymentPercentage: mallShare,
      counterType:
        isPermanentCounter && form.counterType !== ''
          ? counterTypeValues[Number(form.counterType)]
          : undefined,
      hasIntegratedBeautyRoom:
        isPermanentCounter && form.hasIntegratedBeautyRoom !== ''
          ? form.hasIntegratedBeautyRoom === 'true'
          : undefined,
      requiresTemporaryCounter:
        isPermanentCounter && form.requiresTemporaryCounter === 'true',
      temporaryCounterNotes: isPermanentCounter
        ? optionalText(form.temporaryCounterNotes)
        : undefined,
      hasExistingCounter,
      existingCounterLocationRelation:
        hasExistingCounter && form.existingCounterLocationRelation !== ''
          ? counterLocationValues[Number(form.existingCounterLocationRelation)]
          : undefined,
      requiresExistingCounterRemoval:
        hasExistingCounter && form.requiresExistingCounterRemoval === 'true',
      existingCounterRemovalReason: hasExistingCounter
        ? optionalText(form.existingCounterRemovalReason)
        : undefined,
      initialArea: optionalNumber(form.initialArea),
      measuredArea: optionalNumber(form.measuredArea),
      floor: optionalText(form.floor),
      shopNumber: optionalText(form.shopNumber),
      initialRequirements: optionalText(form.initialRequirements),
      responsibleDesignerId: optionalText(form.responsibleDesignerId),
      brandContactName: optionalText(form.brandContactName),
      brandContactPosition: optionalText(form.brandContactPosition),
      brandContactPhone: optionalText(form.brandContactPhone),
      brandContactEmail: optionalText(form.brandContactEmail),
      mallContactName: optionalText(form.mallContactName),
      mallContactPosition: optionalText(form.mallContactPosition),
      mallContactPhone: optionalText(form.mallContactPhone),
      mallContactEmail: optionalText(form.mallContactEmail),
    }

    try {
      const response = await createProject(request)
      if (!response.ok) {
        setErrors(await getApiErrorMessages(response))
        return
      }

      navigate('/projects', {
        replace: true,
        state: { notice: 'Project created successfully.' },
      })
    } catch (error: unknown) {
      setErrors([getErrorMessage(error)])
    } finally {
      setIsSubmitting(false)
    }
  }

  const selectedStore = stores?.find((store) => store.id === form.storeId)
  const selectedBrand = brands.find((brand) => brand.id === form.brandId)
  const selectedMall = malls.find((mall) => mall.id === form.mallId)
  const matchingStores = (stores ?? []).filter((store) => store.brandId === form.brandId && store.mallId === form.mallId)
  const isPermanentCounter = form.projectCategory === '0'
  const hasExistingCounter = form.hasExistingCounter === 'true'

  async function handleCreateStore() {
    if (!selectedBrand || !selectedMall || isCreatingStore) return
    setIsCreatingStore(true)
    setCreateStoreErrors([])
    try {
      const response = await createStore({
        brandId: selectedBrand.id,
        mallId: selectedMall.id,
        storeCode: newStoreCode.trim(),
        unitNumber: newUnitNumber.trim(),
        storeType: newStoreType,
        status: 0,
      })
      if (!response.ok) {
        setCreateStoreErrors(await getApiErrorMessages(response))
        return
      }
      const createdResponse: unknown = await response.json()
      if (!createdResponse || typeof createdResponse !== 'object' || !('id' in createdResponse) || typeof createdResponse.id !== 'string') {
        throw new Error('The Store was created, but the API did not return its identifier.')
      }
      const createdStore: Store = {
        id: createdResponse.id,
        brandId: selectedBrand.id,
        brandName: selectedBrand.name,
        mallId: selectedMall.id,
        mallName: selectedMall.name,
        storeCode: newStoreCode.trim().toUpperCase(),
        unitNumber: newUnitNumber.trim(),
        storeType: newStoreType,
        status: 0,
      }
      setStores((current) => [...(current ?? []), createdStore])
      update('storeId', createdStore.id)
      void fetchStores().then(setStores).catch(() => undefined)
      setNewStoreCode('')
      setNewUnitNumber('')
      setNewStoreType(0)
      setIsCreateStoreOpen(false)
    } catch (error: unknown) {
      setCreateStoreErrors([getErrorMessage(error)])
    } finally {
      setIsCreatingStore(false)
    }
  }

  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Projects / Create</p>
          <h1>Create Project</h1>
          <p className="page-description">
            Create a Project under its Brand-in-Mall Store. Required fields, optional configuration and payment allocation are grouped below.
          </p>
        </div>
        <Link className="button button-secondary" to="/projects">
          Cancel
        </Link>
      </header>

      <form className="form-card" onSubmit={handleSubmit} aria-busy={isSubmitting}>
        <section className="form-section" aria-labelledby="project-details-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow">01 / Project brief</p>
              <h2 id="project-details-heading">Project details</h2>
            </div>
            <span className="required-note">Required fields marked by browser validation</span>
          </div>
          <div className="field-grid">
            <Field label="Brand">
              <select value={form.brandId} onChange={(event) => setForm((current) => ({ ...current, brandId: event.target.value, mallId: '', storeId: '' }))} required>
                <option value="">Select Brand</option>
                {brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
              </select>
            </Field>
            <Field label="Mall">
              <select value={form.mallId} onChange={(event) => setForm((current) => ({ ...current, mallId: event.target.value, storeId: '' }))} disabled={!form.brandId} required>
                <option value="">Select Mall</option>
                {malls.map((mall) => <option key={mall.id} value={mall.id}>{mall.name} · {mall.city}</option>)}
              </select>
            </Field>
            <Field label="Store">
              <select
                name="storeId"
                value={form.storeId}
                onChange={(event) => update('storeId', event.target.value)}
                disabled={!form.brandId || !form.mallId || isLoadingStores || stores === null || matchingStores.length === 0}
                required
              >
                <option value="">{!form.brandId || !form.mallId ? 'Choose Brand and Mall first' : matchingStores.length ? 'Select matching Store' : 'No matching Stores'}</option>
                {matchingStores.map((store) => (
                  <option key={store.id} value={store.id} disabled={!store.storeCode || !store.unitNumber || store.storeType === null}>
                    {store.storeCode ?? 'Store details required'} · Unit {store.unitNumber ?? '—'}{store.storeType === null ? ' · Complete Store details before use' : ''}
                  </option>
                ))}
              </select>
            </Field>
            {form.brandId && form.mallId && (
              <div className="field-grid-span-full">
                <button className="button button-secondary button-small" type="button" onClick={() => { setIsCreateStoreOpen((open) => !open); setCreateStoreErrors([]) }}>
                  {isCreateStoreOpen ? 'Cancel new Store' : 'Create New Store'}
                </button>
              </div>
            )}
            {isCreateStoreOpen && selectedBrand && selectedMall && (
              <div className="field-grid-span-full panel compact-form">
                <h3>Create New Store · {selectedBrand.name} · {selectedMall.name}</h3>
                <p className="section-note">This Store will be associated with the selected Brand and Mall.</p>
                <div className="field-grid field-grid-3">
                  <Field label="Store Code"><input value={newStoreCode} onChange={(event) => setNewStoreCode(event.target.value)} required /></Field>
                  <Field label="Unit Number"><input value={newUnitNumber} onChange={(event) => setNewUnitNumber(event.target.value)} required /></Field>
                  <Field label="Store Type">
                    <select value={newStoreType} onChange={(event) => setNewStoreType(event.target.value === '1' ? 1 : 0)}>
                      <option value={0}>Permanent Counter</option>
                      <option value={1}>Independent Beauty Room</option>
                    </select>
                  </Field>
                </div>
                {createStoreErrors.length > 0 && <div className="alert alert-error" role="alert"><ul>{createStoreErrors.map((message) => <li key={message}>{message}</li>)}</ul></div>}
                <button className="button button-primary button-small" type="button" disabled={isCreatingStore || !newStoreCode.trim() || !newUnitNumber.trim()} onClick={() => void handleCreateStore()}>{isCreatingStore ? 'Creating Store…' : 'Save Store and Select'}</button>
              </div>
            )}
            <Field label="Project nature">
              <select
                name="projectNature"
                value={form.projectNature}
                onChange={(event) => update('projectNature', event.target.value)}
                required
              >
                <option value="">Select a nature</option>
                {natures.map((name, value) => (
                  <option key={name} value={value}>{name}</option>
                ))}
              </select>
            </Field>
            <Field label="Project category">
              <select
                name="projectCategory"
                value={form.projectCategory}
                onChange={(event) => {
                  const value = event.target.value
                  if (value === '1') {
                    setForm((current) => ({
                      ...current,
                      projectCategory: value,
                      counterType: '',
                      hasIntegratedBeautyRoom: '',
                      requiresTemporaryCounter: 'false',
                      temporaryCounterNotes: '',
                    }))
                  } else {
                    update('projectCategory', value)
                  }
                }}
                required
              >
                <option value="">Select a category</option>
                {categories.map((name, value) => (
                  <option key={name} value={value}>{name}</option>
                ))}
              </select>
            </Field>
            <Field label="Planned opening date">
              <input
                name="openingDate"
                type="date"
                value={form.openingDate}
                onChange={(event) => update('openingDate', event.target.value)}
                required
              />
            </Field>
            <Field label="Initial area">
              <input
                name="initialArea"
                type="number"
                step="any"
                value={form.initialArea}
                onChange={(event) => update('initialArea', event.target.value)}
              />
            </Field>
            <Field label="Floor">
              <input name="floor" value={form.floor} onChange={(event) => update('floor', event.target.value)} />
            </Field>
            <Field label="Shop number">
              <input name="shopNumber" value={form.shopNumber} onChange={(event) => update('shopNumber', event.target.value)} />
            </Field>
          </div>
          {selectedStore && (
            <div className="related-record">
              <span className="related-record-mark" aria-hidden="true">S</span>
              <div>
                <strong>{selectedStore.brandName} · {selectedStore.mallName}</strong>
                <p>Brand and Mall names will be saved as project snapshots. Project Number: {selectedStore.storeCode ? `${selectedStore.storeCode}-[assigned on save]` : 'Store details required'}.</p>
              </div>
              <code>{selectedStore.storeCode ?? selectedStore.id}</code>
            </div>
          )}
          {storesError && (
            <div className="alert alert-error" role="alert">
              Unable to load Stores: {storesError}
            </div>
          )}
        </section>

        <section className="form-section" aria-labelledby="payment-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow">02 / Cost allocation</p>
              <h2 id="payment-heading">Payment shares</h2>
            </div>
            <p className="section-note">Shares describe Brand/Mall allocation, not instalments.</p>
          </div>
          <div className="field-grid field-grid-2">
            <Field label="Brand share (%)">
              <input
                name="brandPaymentPercentage"
                type="number"
                min="0"
                max="100"
                step="any"
                value={form.brandPaymentPercentage}
                onChange={(event) => update('brandPaymentPercentage', event.target.value)}
                required
              />
            </Field>
            <Field label="Mall share (%)">
              <input
                name="mallPaymentPercentage"
                type="number"
                min="0"
                max="100"
                step="any"
                value={form.mallPaymentPercentage}
                onChange={(event) => update('mallPaymentPercentage', event.target.value)}
                required
              />
            </Field>
          </div>
        </section>

        {isPermanentCounter && (
          <section className="form-section" aria-labelledby="counter-heading">
            <div className="section-heading">
              <div>
                <p className="eyebrow">03 / Conditional project setup</p>
                <h2 id="counter-heading">Permanent counter</h2>
              </div>
            </div>
            <div className="field-grid">
              <Field label="Counter type">
                <select
                  name="counterType"
                  value={form.counterType}
                  onChange={(event) => update('counterType', event.target.value)}
                  required
                >
                  <option value="">Select a counter type</option>
                  {counterTypes.map((name, value) => (
                    <option key={name} value={value}>{name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Integrated beauty room">
                <select
                  name="hasIntegratedBeautyRoom"
                  value={form.hasIntegratedBeautyRoom}
                  onChange={(event) => update('hasIntegratedBeautyRoom', event.target.value)}
                >
                  <option value="">Not specified</option>
                  <option value="true">Yes</option>
                  <option value="false">No</option>
                </select>
              </Field>
              <Field label="Temporary counter required">
                <select
                  name="requiresTemporaryCounter"
                  value={form.requiresTemporaryCounter}
                  onChange={(event) => update('requiresTemporaryCounter', event.target.value)}
                >
                  <option value="false">No</option>
                  <option value="true">Yes</option>
                </select>
              </Field>
              <Field label="Temporary counter notes">
                <input
                  name="temporaryCounterNotes"
                  value={form.temporaryCounterNotes}
                  onChange={(event) => update('temporaryCounterNotes', event.target.value)}
                />
              </Field>
            </div>
            <p className="inline-note">An integrated beauty room is only valid for a Wall Counter.</p>
          </section>
        )}

        <section className="form-section" aria-labelledby="existing-counter-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow">{isPermanentCounter ? '04' : '03'} / Existing site</p>
              <h2 id="existing-counter-heading">Existing counter</h2>
            </div>
          </div>
          <div className="field-grid">
            <Field label="Is there an existing counter?">
              <select
                name="hasExistingCounter"
                value={form.hasExistingCounter}
                onChange={(event) => {
                  const value = event.target.value
                  if (value === 'false') {
                    setForm((current) => ({
                      ...current,
                      hasExistingCounter: value,
                      existingCounterLocationRelation: '',
                      requiresExistingCounterRemoval: 'false',
                      existingCounterRemovalReason: '',
                    }))
                  } else {
                    update('hasExistingCounter', value)
                  }
                }}
                required
              >
                <option value="">Select yes or no</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </Field>
            {hasExistingCounter && (
              <>
                <Field label="Location relation">
                  <select
                    name="existingCounterLocationRelation"
                    value={form.existingCounterLocationRelation}
                    onChange={(event) => update('existingCounterLocationRelation', event.target.value)}
                    required
                  >
                    <option value="">Select a relation</option>
                    {counterLocations.map((name, value) => (
                      <option key={name} value={value}>{name}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Removal required">
                  <select
                    name="requiresExistingCounterRemoval"
                    value={form.requiresExistingCounterRemoval}
                    onChange={(event) => update('requiresExistingCounterRemoval', event.target.value)}
                  >
                    <option value="false">No</option>
                    <option value="true">Yes</option>
                  </select>
                </Field>
                <Field label="Removal reason">
                  <input
                    name="existingCounterRemovalReason"
                    value={form.existingCounterRemovalReason}
                    onChange={(event) => update('existingCounterRemovalReason', event.target.value)}
                  />
                </Field>
              </>
            )}
          </div>
        </section>

        <details className="form-section optional-section">
          <summary>
            <span>
              <span className="eyebrow">Optional information</span>
              <strong>Requirements, assignment and contacts</strong>
            </span>
            <span className="summary-hint">Open optional fields</span>
          </summary>
          <div className="field-grid">
            <Field label="Measured area">
              <input name="measuredArea" type="number" step="any" value={form.measuredArea} onChange={(event) => update('measuredArea', event.target.value)} />
            </Field>
            <Field label="Responsible Designer user ID">
              <input name="responsibleDesignerId" value={form.responsibleDesignerId} onChange={(event) => update('responsibleDesignerId', event.target.value)} />
            </Field>
            <Field label="Initial requirements">
              <textarea name="initialRequirements" value={form.initialRequirements} onChange={(event) => update('initialRequirements', event.target.value)} />
            </Field>
            <Field label="Brand contact name">
              <input name="brandContactName" value={form.brandContactName} onChange={(event) => update('brandContactName', event.target.value)} />
            </Field>
            <Field label="Brand contact position">
              <input name="brandContactPosition" value={form.brandContactPosition} onChange={(event) => update('brandContactPosition', event.target.value)} />
            </Field>
            <Field label="Brand contact phone">
              <input name="brandContactPhone" value={form.brandContactPhone} onChange={(event) => update('brandContactPhone', event.target.value)} />
            </Field>
            <Field label="Brand contact email">
              <input name="brandContactEmail" value={form.brandContactEmail} onChange={(event) => update('brandContactEmail', event.target.value)} />
            </Field>
            <Field label="Mall contact name">
              <input name="mallContactName" value={form.mallContactName} onChange={(event) => update('mallContactName', event.target.value)} />
            </Field>
            <Field label="Mall contact position">
              <input name="mallContactPosition" value={form.mallContactPosition} onChange={(event) => update('mallContactPosition', event.target.value)} />
            </Field>
            <Field label="Mall contact phone">
              <input name="mallContactPhone" value={form.mallContactPhone} onChange={(event) => update('mallContactPhone', event.target.value)} />
            </Field>
            <Field label="Mall contact email">
              <input name="mallContactEmail" value={form.mallContactEmail} onChange={(event) => update('mallContactEmail', event.target.value)} />
            </Field>
          </div>
        </details>

        {errors.length > 0 && (
          <div className="alert alert-error" role="alert">
            <strong>Project could not be created</strong>
            <ul>{errors.map((error, index) => <li key={`${error}-${index}`}>{error}</li>)}</ul>
          </div>
        )}

        <div className="form-footer">
          <p>Created by the development seed user. Project status starts as Active.</p>
          <div className="button-row">
            <Link className="button button-secondary" to="/projects">Cancel</Link>
            <button className="button button-primary" type="submit" disabled={isSubmitting || isLoadingStores || stores === null || stores.length === 0}>
              {isSubmitting ? 'Creating project…' : 'Create project'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
