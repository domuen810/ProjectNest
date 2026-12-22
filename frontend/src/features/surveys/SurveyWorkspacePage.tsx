import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type ReactNode,
  type SetStateAction,
} from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import FileName from '../../components/FileName'
import RegisterTitle from '../../components/RegisterTitle'
import {
  confirmSurveyVisit,
  createSurveyVisit,
  createSurveyWorkOrder,
  downloadSurveyFile,
  fetchSurveyWorkspace,
  getErrorMessage,
  surveyFileDownloadUrl,
  transitionSurvey,
  updateSurveyVisit,
  updateSurveyWorkOrder,
  uploadSurveyFile,
} from '../../lib/api'
import { formatDate, formatDateTime } from '../../lib/format'
import { useIdentity } from '../identity/IdentityContext'
import type {
  SurveyProjectOption,
  SurveyPersonnel,
  SurveyWorkspace,
  SurveyWorkspaceRecord,
  SurveyWorkOrder,
  SurveyVisit,
} from '../../types'

import { visitTypes, visitTypeLabel } from './surveyTypes'

const surveyTypes = Object.keys(visitTypes)
const workOrderStatuses = ['Planned', 'InProgress', 'Paused', 'Completed', 'Cancelled']
type SurveyVisitAction = 'edit' | 'source-file' | 'report' | 'confirm'
type SurveyWorkOrderAction = 'edit' | 'add-visit' | 'final-report' | 'complete' | 'cancel'
const fileCategories = [
  'SitePhoto',
  'MeasurementSketch',
  'MallProvidedFile',
  'SurveyForm',
  'SurveyFormTemplate',
  'CompletedSurveyForm',
  'Other',
]

function surveyExpansionStorageKey(userId: string) {
  return `projectnest.survey.expanded-work-orders.${userId}`
}

function readExpandedWorkOrders(userId: string | undefined): Set<string> {
  if (!userId) return new Set()
  try {
    const stored = sessionStorage.getItem(surveyExpansionStorageKey(userId))
    if (stored === null) return new Set()
    const ids: unknown = JSON.parse(stored)
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string')) {
      throw new Error('Invalid saved survey expansion state.')
    }
    return new Set(ids)
  } catch (error) {
    console.warn('Unable to restore survey expansion state.', error)
    return new Set()
  }
}

function displayValue(value: string) {
  return value.replace(/([a-z])([A-Z])/g, '$1 $2')
}

function currentSurveyNode(workOrder: SurveyWorkOrder) {
  if (workOrder.status === 'Completed') {
    return { label: 'Work order completed', status: 'Completed' }
  }
  if (workOrder.status === 'Cancelled') {
    return { label: 'Survey cancelled', status: 'Cancelled' }
  }
  if (workOrder.status === 'Paused') {
    return { label: 'Survey paused', status: 'Paused' }
  }

  const activeVisitIndex = workOrder.visits.findIndex((visit) => visit.status === 'InProgress')
  if (activeVisitIndex >= 0) {
    return { label: `Visit ${activeVisitIndex + 1} · In Progress`, status: 'InProgress' }
  }
  const plannedVisitIndex = workOrder.visits.findIndex((visit) => visit.status === 'Planned')
  if (plannedVisitIndex >= 0) {
    return { label: `Visit ${plannedVisitIndex + 1} · Planned`, status: 'Planned' }
  }
  if (workOrder.status === 'InProgress' && workOrder.visits.length > 0) {
    return { label: 'Ready to complete survey', status: 'InProgress' }
  }
  if (workOrder.status === 'InProgress') {
    return { label: 'Survey work order · In Progress', status: 'InProgress' }
  }
  if (workOrder.status === 'Planned') {
    return { label: 'Survey work order · Planned', status: 'Planned' }
  }

  return { label: 'No active visit', status: workOrder.status }
}

function ProjectSummaryCard({
  project,
  workOrderNotes,
  projectHref,
  isEditing = false,
  onEditDetails,
  children,
}: {
  project: SurveyProjectOption
  workOrderNotes?: string | null
  projectHref?: string
  isEditing?: boolean
  onEditDetails?: () => void
  children?: ReactNode
}) {
  const area = project.measuredArea ?? project.initialArea
  const location = [project.floor, project.shopNumber].filter(Boolean).join(' · ')

  return (
    <section className="survey-project-summary" aria-label="Selected project information">
      <div className="survey-project-summary-heading">
        <div>
          <strong>{project.projectNumber}</strong>
          <span>{project.brandNameSnapshot} · {project.mallNameSnapshot}</span>
        </div>
        {(projectHref || onEditDetails) && (
          <div className="survey-project-summary-actions">
            {projectHref && (
              <Link className="button button-secondary button-small" to={projectHref}>
                Open project
              </Link>
            )}
            {onEditDetails && (
              <button
                aria-expanded={isEditing}
                className="button button-secondary button-small"
                onClick={onEditDetails}
                type="button"
              >
                {isEditing ? 'Close edit' : 'Edit details'}
              </button>
            )}
          </div>
        )}
      </div>
      <dl className="survey-project-summary-grid">
        <div><dt>Project location</dt><dd>{location || 'Not provided'}</dd></div>
        <div><dt>Area</dt><dd>{area === null ? 'Not provided' : `${area} m²`}</dd></div>
        <div><dt>Expected opening</dt><dd>{formatDate(project.openingDate)}</dd></div>
        <div><dt>Mall address</dt><dd>{project.mallCity}, {project.mallAddress}</dd></div>
        {workOrderNotes !== undefined && (
          <div className="survey-project-summary-note">
            <dt>Work order note</dt>
            <dd>{workOrderNotes || 'Not provided'}</dd>
          </div>
        )}
        <div className="survey-project-summary-contact">
          <dt>Mall contact</dt>
          <dd>
            {[project.mallContactName, project.mallContactPosition]
              .filter(Boolean)
              .join(' · ') || 'Not provided'}
            {(project.mallContactPhone || project.mallContactEmail) && (
              <small>
                {[project.mallContactPhone, project.mallContactEmail]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            )}
          </dd>
        </div>
      </dl>
      {children}
    </section>
  )
}

function FileLinks({
  files,
}: {
  files: { id: string; originalFileName: string; uploadedAt: string; category?: string }[]
}) {
  const [error, setError] = useState<string | null>(null)

  if (files.length === 0) return null

  return (
    <div className="survey-file-links">
      <h4>Documents</h4>
      <ul>
        {files.map((file) => (
          <li key={file.id}>
            <span>
              {file.category && <strong>{file.category} · </strong>}
              <FileName name={file.originalFileName} previewUrl={surveyFileDownloadUrl(file.id)} /> · {formatDateTime(file.uploadedAt)}
            </span>
            <button
              className="button button-secondary button-small"
              onClick={() => {
                setError(null)
                void downloadSurveyFile(file.id, file.originalFileName).catch((downloadError: unknown) =>
                  setError(getErrorMessage(downloadError)),
                )
              }}
              type="button"
            >
              Download
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="inline-error" role="alert">{error}</p>}
    </div>
  )
}

function useSurveyAction(onRefresh: () => Promise<void>) {
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const run = useCallback(async (action: () => Promise<unknown>) => {
    setError(null)
    setIsSaving(true)
    try {
      await action()
      await onRefresh()
    } catch (actionError: unknown) {
      setError(getErrorMessage(actionError))
    } finally {
      setIsSaving(false)
    }
  }, [onRefresh])

  return { error, isSaving, run }
}

function PersonnelFields({
  personnel,
  setPersonnel,
  disabled = false,
}: {
  personnel: SurveyPersonnel[]
  setPersonnel: Dispatch<SetStateAction<SurveyPersonnel[]>>
  disabled?: boolean
}) {
  const updatePersonnel = (index: number, field: keyof SurveyPersonnel, value: string) => {
    setPersonnel((current) => current.map((person, personIndex) =>
      personIndex === index ? { ...person, [field]: value } : person,
    ))
  }

  return (
    <div className="survey-personnel-editor">
      <div className="survey-section-heading">
        <h5>Survey personnel</h5>
        <button
          className="button button-secondary button-small"
          disabled={disabled}
          onClick={() => setPersonnel((current) => [...current, { name: '', phone: '' }])}
          type="button"
        >
          Add person
        </button>
      </div>
      {personnel.map((person, index) => (
        <div className="survey-person-row" key={`person-${index}`}>
          <label className="field">
            Name
            <input
              disabled={disabled}
              onChange={(event) => updatePersonnel(index, 'name', event.target.value)}
              required
              value={person.name}
            />
          </label>
          <label className="field">
            Phone
            <input
              disabled={disabled}
              onChange={(event) => updatePersonnel(index, 'phone', event.target.value)}
              required
              value={person.phone}
            />
          </label>
          <button
            aria-label={`Remove ${person.name || 'person'}`}
            className="button button-secondary button-small"
            disabled={disabled || personnel.length === 1}
            onClick={() => setPersonnel((current) =>
              current.filter((_, personIndex) => personIndex !== index),
            )}
            type="button"
          >
            Remove
          </button>
        </div>
      ))}
    </div>
  )
}

function SurveyVisitEditor({
  workOrder,
  visit,
  visitNumber,
  canConfirm,
  onRefresh,
}: {
  workOrder: SurveyWorkOrder
  visit: SurveyVisit
  visitNumber: number
  canConfirm: boolean
  onRefresh: () => Promise<void>
}) {
  const { error, isSaving, run } = useSurveyAction(onRefresh)
  const [expanded, setExpanded] = useState(false)
  const [statusMenuOpen, setStatusMenuOpen] = useState(false)
  const statusButtonRef = useRef<HTMLButtonElement>(null)
  const [activeAction, setActiveAction] = useState<SurveyVisitAction | null>(null)
  const [plannedDate, setPlannedDate] = useState(visit.plannedDate)
  const [actualVisitDate, setActualVisitDate] = useState(visit.actualVisitDate ?? '')
  const [personnel, setPersonnel] = useState<SurveyPersonnel[]>(
    visit.personnel.length > 0
      ? visit.personnel
      : [{ name: '', phone: '' }],
  )
  const [findings, setFindings] = useState(visit.findings ?? '')
  const [notes, setNotes] = useState(visit.notes ?? '')
  const [hasMeasurementResult, setHasMeasurementResult] = useState(true)
  const [noResultReason, setNoResultReason] = useState('')
  const [fileCategory, setFileCategory] = useState('MeasurementSketch')

  function toggleAction(action: SurveyVisitAction) {
    setActiveAction((current) => current === action ? null : action)
  }

  const onUpload = (
    event: FormEvent<HTMLFormElement>,
    endpoint: string,
  ) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const file = formData.get('file')
    if (!(file instanceof File) || file.size === 0) {
      void run(async () => {
        throw new Error('Choose a non-empty file to upload.')
      })
      return
    }
    void run(() => uploadSurveyFile(endpoint, file))
  }

  const canEdit = !visit.confirmedAt && visit.status !== 'Cancelled' &&
    workOrder.status !== 'Paused' && workOrder.status !== 'Completed' && workOrder.status !== 'Cancelled'
  const canCompleteVisit = canConfirm && canEdit && visit.status !== 'Completed'
  const canChangeStatus = visit.status === 'Planned' || visit.status === 'InProgress'
  const visitPath = `/surveys/work-orders/${workOrder.id}/visits/${visit.id}`
  const files = [
    ...visit.files.map(({ category, file }) => ({
      ...file,
      category: displayValue(category),
    })),
    ...(visit.visitReportFile
      ? [{ ...visit.visitReportFile, category: 'Visit report' }]
      : []),
  ]

  return (
    <section className="survey-visit panel">
      <div className="survey-visit-header">
        <button
          aria-expanded={expanded}
          className="survey-visit-toggle"
          onClick={() => setExpanded((current) => !current)}
          type="button"
        >
          <span className="survey-visit-summary-line">
            <strong>Survey visit {visitNumber}</strong>
            <span>
              {visit.actualVisitDate
                ? `Visited ${formatDate(visit.actualVisitDate)}`
                : `Planned ${formatDate(visit.plannedDate)}`}
            </span>
            <span
              className="survey-visit-summary-personnel"
              title={visit.personnel.length > 0
                ? `Personnel: ${visit.personnel.map((person) => `${person.name} (${person.phone})`).join(', ')}`
                : 'Survey personnel not recorded'}
            >
              {visit.personnel.length > 0
                ? `Personnel: ${visit.personnel.map((person) => `${person.name} (${person.phone})`).join(', ')}`
                : 'Survey personnel not recorded'}
            </span>
          </span>
        </button>
        {canChangeStatus ? (
          <div
            className="survey-visit-status-menu"
            onMouseEnter={() => setStatusMenuOpen(true)}
            onMouseLeave={(event) => {
              if (!event.currentTarget.contains(document.activeElement)) setStatusMenuOpen(false)
            }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setStatusMenuOpen(false)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setStatusMenuOpen(false)
                statusButtonRef.current?.focus()
              }
            }}
          >
            <button
              aria-expanded={statusMenuOpen}
              aria-label={`Visit ${visitNumber} status: ${displayValue(visit.status)}`}
              className={`survey-status survey-status-button survey-status--${visit.status.toLowerCase()}`}
              onClick={() => setStatusMenuOpen(true)}
              ref={statusButtonRef}
              type="button"
            >
              {displayValue(visit.status)}
            </button>
            {statusMenuOpen && (
              <div className="survey-visit-status-options">
                <button
                  className="button button-secondary button-small"
                  disabled={!canCompleteVisit || isSaving}
                  onClick={() => {
                    setStatusMenuOpen(false)
                    setExpanded(true)
                    setActiveAction('confirm')
                  }}
                  type="button"
                >
                  Done
                </button>
                {!canConfirm && <p className="survey-next-step-waiting">Only the assigned responsible Designer can confirm this visit.</p>}
                {canConfirm && !canEdit && <p className="survey-next-step-waiting">Resume the survey before confirming this visit.</p>}
              </div>
            )}
          </div>
        ) : (
          <span className={`survey-status survey-status--${visit.status.toLowerCase()}`}>
            {displayValue(visit.status)}
          </span>
        )}
      </div>

      {expanded && (
        <div className="survey-visit-details">
          <dl className="survey-visit-summary">
            <div>
              <dt>Actual visit date</dt>
              <dd>{visit.actualVisitDate ? formatDate(visit.actualVisitDate) : 'Not recorded'}</dd>
            </div>
            <div>
              <dt>Survey personnel</dt>
              <dd>
                {visit.personnel.length > 0
                  ? visit.personnel.map((person) => `${person.name} (${person.phone})`).join(', ')
                  : 'Not recorded'}
              </dd>
            </div>
            {visit.findings && <div><dt>Findings</dt><dd>{visit.findings}</dd></div>}
            {visit.notes && <div><dt>Visit notes</dt><dd>{visit.notes}</dd></div>}
            {visit.confirmedByDesignerName && (
              <div>
                <dt>Confirmed by</dt>
                <dd>
                  {visit.confirmedByDesignerName} · {formatDateTime(visit.confirmedAt)}
                  {visit.noResultReason ? ` · No result: ${visit.noResultReason}` : ''}
                </dd>
              </div>
            )}
          </dl>

          <div className="survey-node-actions">
            {canEdit && (
              <button
                className="button button-secondary button-small"
                onClick={() => toggleAction('edit')}
                type="button"
              >
                Edit visit
              </button>
            )}
            <button
              className="button button-secondary button-small"
              onClick={() => toggleAction('source-file')}
              type="button"
            >
              Add measurement file
            </button>
            <button
              className="button button-secondary button-small"
              onClick={() => toggleAction('report')}
              type="button"
            >
              <span aria-hidden="true" className="material-symbols-outlined">upload</span>
              Upload visit report
            </button>
          </div>

          {activeAction === 'edit' && (
            <form
              className="survey-action-panel survey-form"
              onSubmit={(event) => {
                event.preventDefault()
                void run(() => updateSurveyVisit(workOrder.id, visit.id, {
                  plannedDate,
                  actualVisitDate: actualVisitDate || null,
                  personnel,
                  findings: findings || null,
                  notes: notes || null,
                }))
              }}
            >
              <div className="field-grid field-grid-2">
                <label className="field">
                  Planned date
                  <input
                    disabled={!canEdit || isSaving}
                    onChange={(event) => setPlannedDate(event.target.value)}
                    required
                    type="date"
                    value={plannedDate}
                  />
                </label>
                <label className="field">
                  Actual visit date
                  <input
                    disabled={!canEdit || isSaving || Boolean(visit.actualVisitDate)}
                    onChange={(event) => setActualVisitDate(event.target.value)}
                    type="date"
                    value={actualVisitDate}
                  />
                </label>
                <label className="field">
                  Findings
                  <textarea
                    disabled={!canEdit || isSaving}
                    onChange={(event) => setFindings(event.target.value)}
                    value={findings}
                  />
                </label>
                <label className="field">
                  Visit notes
                  <textarea
                    disabled={!canEdit || isSaving}
                    onChange={(event) => setNotes(event.target.value)}
                    value={notes}
                  />
                </label>
              </div>
              <PersonnelFields
                disabled={!canEdit || isSaving}
                personnel={personnel}
                setPersonnel={setPersonnel}
              />
              <button className="button button-primary button-small" disabled={!canEdit || isSaving} type="submit">
                Save visit
              </button>
            </form>
          )}

          {activeAction === 'confirm' && canCompleteVisit && (
              <form
                className="survey-action-panel survey-form survey-confirm-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  void run(() => confirmSurveyVisit(workOrder.id, visit.id, {
                    hasMeasurementResult,
                    noResultReason: hasMeasurementResult ? null : noResultReason,
                  }))
                }}
              >
                <h5>Complete visit</h5>
                <p className="survey-next-step-waiting">Visit files and reports are optional.</p>
                <label className="survey-checkbox">
                  <input
                    autoFocus
                    checked={hasMeasurementResult}
                    onChange={(event) => setHasMeasurementResult(event.target.checked)}
                    type="checkbox"
                  />
                  Usable measurement result recorded
                </label>
                {!hasMeasurementResult && (
                  <label className="field">
                    Reason no usable result is available
                    <textarea
                      onChange={(event) => setNoResultReason(event.target.value)}
                      required
                      value={noResultReason}
                    />
                  </label>
                )}
                {hasMeasurementResult && !visit.actualVisitDate && (
                  <p className="inline-error">Record the actual visit date using Edit visit before confirming.</p>
                )}
                <button
                  className="button button-primary button-small"
                  disabled={isSaving || (hasMeasurementResult && !visit.actualVisitDate)}
                  type="submit"
                >
                  Confirm completion
                </button>
              </form>
            )}

          {activeAction === 'source-file' && (
            <form
              className="survey-action-panel survey-upload-form"
              onSubmit={(event) => onUpload(event, `${visitPath}/files/${fileCategory}`)}
            >
              <label className="field">
                File type
                <select
                  disabled={isSaving}
                  onChange={(event) => setFileCategory(event.target.value)}
                  value={fileCategory}
                >
                  {fileCategories.map((category) => (
                    <option key={category} value={category}>{displayValue(category)}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                Measurement or source file
                <input accept="*/*" disabled={isSaving} name="file" type="file" />
              </label>
              <button className="button button-secondary button-small" disabled={isSaving} type="submit">
                <span aria-hidden="true" className="material-symbols-outlined">upload</span>
                Upload file
              </button>
            </form>
          )}

          {activeAction === 'report' && (
            <form
              className="survey-action-panel survey-upload-form"
              onSubmit={(event) => onUpload(event, `${visitPath}/report`)}
            >
              <label className="field">
                Visit report
                <input disabled={isSaving} name="file" type="file" />
              </label>
              <button className="button button-secondary button-small" disabled={isSaving} type="submit">
                <span aria-hidden="true" className="material-symbols-outlined">upload</span>
                Upload report
              </button>
            </form>
          )}

          <FileLinks files={files} />
          {error && <p className="inline-error" role="alert">{error}</p>}
        </div>
      )}
    </section>
  )
}

function SurveyWorkOrderCard({
  record,
  project,
  canConfirm,
  expanded,
  onToggleExpanded,
  onRefresh,
}: {
  record: SurveyWorkspaceRecord
  project?: SurveyProjectOption
  canConfirm: boolean
  expanded: boolean
  onToggleExpanded: () => void
  onRefresh: () => Promise<void>
}) {
  const workOrder = record.workOrder
  const surveyName = `${record.projectNumber}_${String(workOrder.surveyNumber).padStart(3, '0')}_site_survey`
  const { error, isSaving, run } = useSurveyAction(onRefresh)
  const [activeAction, setActiveAction] = useState<SurveyWorkOrderAction | null>(null)
  const [notes, setNotes] = useState(workOrder.notes ?? '')
  const [newVisitType, setNewVisitType] = useState('')
  const [newVisitDate, setNewVisitDate] = useState('')
  const [nextStepOpen, setNextStepOpen] = useState(false)
  const [newVisitPersonnel, setNewVisitPersonnel] = useState<SurveyPersonnel[]>([
    { name: '', phone: '' },
  ])
  const terminal = workOrder.status === 'Completed' || workOrder.status === 'Cancelled'
  const paused = workOrder.status === 'Paused'
  const hasOpenVisit = workOrder.visits.some(
    (visit) => visit.status === 'Planned' || visit.status === 'InProgress',
  )
  const progress = currentSurveyNode(workOrder)
  const designerName = project ? project.responsibleDesignerName ?? 'Not assigned' : 'Unavailable'
  const workOrderPath = `/surveys/work-orders/${workOrder.id}`
  const workOrderFiles = workOrder.finalSurveyReportFile
    ? [{ ...workOrder.finalSurveyReportFile, category: 'Measurement report' }]
    : []

  function toggleAction(action: SurveyWorkOrderAction) {
    setActiveAction((current) => current === action ? null : action)
  }

  return (
    <article className="panel survey-work-order">
      <button
        aria-label={`${surveyName} detail`}
        aria-expanded={expanded}
        className="survey-work-order-toggle"
        onClick={onToggleExpanded}
        type="button"
      >
        <span className="survey-work-order-summary">
          <strong title={surveyName}>{surveyName}</strong>
          <span>{visitTypeLabel(workOrder.surveyType)}</span>
          <span
            className="survey-work-order-summary-created"
            title={`Created: ${formatDateTime(workOrder.createdAt)}`}
          >
            Created: {formatDateTime(workOrder.createdAt)}
          </span>
          <span
            className="survey-work-order-summary-designer"
            title={`Responsible designer: ${designerName}`}
          >
            Designer: {designerName}
          </span>
          <span
            className={`survey-status survey-status--${progress.status.toLowerCase()} survey-work-order-summary-progress`}
            title={`Progress: ${progress.label}`}
          >
            Progress: {progress.label}
          </span>
        </span>
      </button>
      {expanded && (
        <div className="survey-work-order-content stitch-work-order-detail">
          <div className="stitch-detail-breadcrumb">
            <span>Projects / {record.projectNumber} / Surveys / SWO-{String(workOrder.surveyNumber).padStart(3, '0')}</span>
            <div><button onClick={onToggleExpanded} type="button">← Return to Surveys Register</button><Link to={`/projects/${record.projectId}`}>Open Project →</Link></div>
          </div>
          <section className="stitch-project-header-card">
            <div>
              <div className="stitch-header-chips">
                <span>{record.projectNumber}</span>
                <span>Type: {visitTypeLabel(workOrder.surveyType)}</span>
              </div>
              <h2 className="workspace-record-title">Survey Work Order: SWO-{String(workOrder.surveyNumber).padStart(3, '0')}</h2>
              <p>Created {formatDateTime(workOrder.createdAt)} · Current Responsible Designer: {designerName}</p>
            </div>
            <div className="stitch-order-state">
              <small>Work Order Status</small>
              <strong><i />Work Order Status: {displayValue(workOrder.status)}</strong>
            </div>
          </section>
          <nav className="stitch-project-tabs" aria-label="Project sections">
            <Link to={`/projects/${record.projectId}`}>Overview</Link>
            <Link className="active" to={`/surveys?projectId=${record.projectId}`}>Surveys</Link>
            <Link to={`/drawings?projectId=${record.projectId}`}>Drawings</Link>
            <Link to={`/production?projectId=${record.projectId}`}>Production</Link>
            <Link to={`/projects/${record.projectId}#timeline`}>History</Link>
          </nav>
          {project && (
            <ProjectSummaryCard
              isEditing={activeAction === 'edit'}
              onEditDetails={workOrder.status === 'Planned'
                ? () => toggleAction('edit')
                : undefined}
              project={project}
              projectHref={`/projects/${record.projectId}`}
              workOrderNotes={workOrder.notes}
            >
              {activeAction === 'edit' && workOrder.status === 'Planned' && (
                <form
                  className="survey-action-panel survey-form"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void run(async () => {
                      const result = await updateSurveyWorkOrder(workOrder.id, {
                        plannedSurveyDate: workOrder.plannedSurveyDate,
                        notes: notes || null,
                      })
                      setActiveAction(null)
                      return result
                    })
                  }}
                >
                  <label className="field">
                    Work order notes
                    <textarea
                      disabled={isSaving}
                      onChange={(event) => setNotes(event.target.value)}
                      value={notes}
                    />
                  </label>
                  <button className="button button-primary button-small" disabled={isSaving} type="submit">
                    Save details
                  </button>
                  {error && <p className="inline-error" role="alert">{error}</p>}
                </form>
              )}
            </ProjectSummaryCard>
          )}

          <h3 className="survey-timeline-title">Survey timeline</h3>
          {!terminal && (
            <div className="survey-node-actions">
              <button
                className="button button-secondary button-small"
                disabled={isSaving}
                onClick={() => void run(() => transitionSurvey(
                  `${workOrderPath}/${paused ? 'resume' : 'pause'}`,
                ))}
                type="button"
              >
                {paused ? 'Resume survey' : 'Pause survey'}
              </button>
              <button
                className="button button-secondary button-small"
                disabled={isSaving}
                onClick={() => toggleAction('cancel')}
                type="button"
              >
                Cancel survey
              </button>
              <button
                className="button button-secondary button-small"
                disabled={isSaving || paused}
                onClick={() => toggleAction('complete')}
                type="button"
              >
                Complete work order
              </button>
              {activeAction === 'cancel' && (
                <div className="survey-action-panel">
                  <p>Cancel this survey and its unfinished visits? Records will be retained.</p>
                  <div className="survey-node-actions">
                    <button
                      className="button button-primary button-small"
                      disabled={isSaving}
                      onClick={() => void run(async () => {
                        const result = await transitionSurvey(`${workOrderPath}/cancel`)
                        setActiveAction(null)
                        return result
                      })}
                      type="button"
                    >
                      Confirm cancellation
                    </button>
                    <button
                      className="button button-secondary button-small"
                      disabled={isSaving}
                      onClick={() => setActiveAction(null)}
                      type="button"
                    >
                      Keep survey
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          {activeAction === 'complete' && !terminal && !paused && (
            <div className="survey-action-panel">
              {!canConfirm && <p className="survey-next-step-waiting">Only the assigned responsible Designer can complete this survey.</p>}
              {hasOpenVisit && <p className="survey-next-step-waiting">Complete or cancel the current visit first.</p>}
              {workOrder.visits.length === 0 && <p className="survey-next-step-waiting">At least one visit is required.</p>}
              {canConfirm && (
                <div className="survey-node-actions">
                  <button
                    className="button button-secondary button-small"
                    disabled={isSaving}
                    onClick={() => setActiveAction('final-report')}
                    type="button"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined">upload</span>
                    Upload measurement report
                  </button>
                  <button
                    className="button button-primary button-small"
                    disabled={isSaving || hasOpenVisit || !workOrder.finalSurveyReportFile || workOrder.visits.length === 0}
                    onClick={() => void run(async () => {
                      const result = await transitionSurvey(`${workOrderPath}/complete`)
                      setActiveAction(null)
                      return result
                    })}
                    type="button"
                  >
                    Confirm work order completion
                  </button>
                  {!workOrder.finalSurveyReportFile && (
                    <span className="survey-next-step-waiting">A measurement report is required.</span>
                  )}
                </div>
              )}
            </div>
          )}
          {activeAction === 'final-report' && !terminal && !paused && canConfirm && (
            <form
              className="survey-action-panel survey-upload-form"
              onSubmit={(event) => {
                event.preventDefault()
                const file = new FormData(event.currentTarget).get('file')
                if (file instanceof File && file.size > 0) {
                  void run(async () => {
                    const result = await uploadSurveyFile(`${workOrderPath}/final-report`, file)
                    setActiveAction('complete')
                    return result
                  })
                } else {
                  void run(async () => {
                    throw new Error('Choose a non-empty file to upload.')
                  })
                }
              }}
            >
              <label className="field">
                Measurement report
                <input disabled={isSaving} name="file" type="file" />
              </label>
              <button className="button button-primary button-small" disabled={isSaving} type="submit">
                <span aria-hidden="true" className="material-symbols-outlined">upload</span>
                Upload measurement report
              </button>
              <button className="button button-secondary button-small" onClick={() => setActiveAction('complete')} type="button">
                Back
              </button>
            </form>
          )}
          {error && activeAction !== 'edit' && <p className="inline-error" role="alert">{error}</p>}
          <div className="survey-timeline">
            <div className="survey-timeline-item survey-timeline-item--created">
              <span className="survey-timeline-marker survey-timeline-marker--created" />
              <div className="survey-timeline-created-content">
                <strong>Work order created</strong>
                <small>
                  {formatDateTime(workOrder.createdAt)} · {workOrder.createdByName ?? 'Unknown'}
                </small>
              </div>
            </div>
            {workOrder.visits.map((visit, index) => (
              <div className="survey-timeline-item" key={visit.id}>
                <span
                  className={`survey-timeline-marker survey-timeline-marker--${visit.status.toLowerCase()}`}
                />
                <SurveyVisitEditor
                  canConfirm={canConfirm}
                  onRefresh={onRefresh}
                  visit={visit}
                  visitNumber={index + 1}
                  workOrder={workOrder}
                />
              </div>
            ))}
            <div className="survey-timeline-item survey-timeline-item--next-step">
              <span
                className={`survey-timeline-marker survey-timeline-marker--${progress.status.toLowerCase()}`}
              />
              <div className="survey-timeline-next-step">
                <div className="survey-node-actions">
                  {workOrder.status === 'Cancelled' ? (
                    <Link
                      className="button button-secondary button-small"
                      to={`/projects/${record.projectId}`}
                    >
                      Open project
                    </Link>
                  ) : workOrder.status === 'Completed' ? (
                    <span className="survey-next-step-waiting">Work order completed.</span>
                  ) : paused ? (
                    <span className="survey-next-step-waiting">Resume the survey before continuing.</span>
                  ) : hasOpenVisit ? (
                    <span className="survey-next-step-waiting">
                      Complete the current visit before continuing.
                    </span>
                  ) : (
                    <div
                      className="survey-next-step-menu"
                      onMouseEnter={() => setNextStepOpen(true)}
                      onMouseLeave={() => setNextStepOpen(false)}
                      onBlur={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget)) setNextStepOpen(false)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') setNextStepOpen(false)
                      }}
                    >
                      <button
                        aria-expanded={nextStepOpen}
                        className="button button-secondary button-small"
                        onClick={() => setNextStepOpen(true)}
                        type="button"
                      >
                        Next step
                      </button>
                      {nextStepOpen && (
                        <div className="survey-next-step-options">
                          <button
                            className="button button-secondary button-small"
                            onClick={() => {
                              setNextStepOpen(false)
                              setActiveAction('add-visit')
                            }}
                            type="button"
                          >
                            Add visit
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {activeAction === 'add-visit' && !terminal && !paused && !hasOpenVisit && (
                  <form
                    className="survey-action-panel survey-add-visit"
                    onSubmit={(event) => {
                      event.preventDefault()
                      void run(async () => {
                        const result = await createSurveyVisit(
                          workOrder.id,
                          newVisitType,
                          newVisitDate,
                          newVisitPersonnel,
                        )
                        setNewVisitType('')
                        setNewVisitDate('')
                        setNewVisitPersonnel([{ name: '', phone: '' }])
                        setActiveAction(null)
                        return result
                      })
                    }}
                  >
                    <label className="field">
                      Visit type
                      <select required disabled={isSaving} value={newVisitType} onChange={event => setNewVisitType(event.target.value)}>
                        <option value="">Select visit type</option>
                        {Object.entries(visitTypes).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                      </select>
                    </label>
                    <label className="field">
                      Planned measurement date
                      <input
                        disabled={isSaving}
                        onChange={(event) => setNewVisitDate(event.target.value)}
                        required
                        type="date"
                        value={newVisitDate}
                      />
                    </label>
                    <PersonnelFields
                      disabled={isSaving}
                      personnel={newVisitPersonnel}
                      setPersonnel={setNewVisitPersonnel}
                    />
                    <div className="survey-node-actions">
                      <button className="button button-primary button-small" disabled={isSaving} type="submit">
                        Create visit
                      </button>
                      <button
                        className="button button-secondary button-small"
                        disabled={isSaving}
                        onClick={() => setActiveAction(null)}
                        type="button"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                <FileLinks files={workOrderFiles} />
              </div>
            </div>
          </div>
        </div>
      )}
    </article>
  )
}

function CreateWorkOrderForm({
  projects,
  defaultProjectId,
  onCreated,
  onCancel,
}: {
  projects: SurveyProjectOption[]
  defaultProjectId: string
  onCreated: (record: SurveyWorkspaceRecord) => Promise<void>
  onCancel: () => void
}) {
  const [projectId, setProjectId] = useState(
    defaultProjectId || projects[0]?.id || '',
  )
  const [projectSearch, setProjectSearch] = useState('')
  const [firstVisitPlannedDate, setFirstVisitPlannedDate] = useState('')
  const [firstVisitPersonnel, setFirstVisitPersonnel] = useState<SurveyPersonnel[]>([
    { name: '', phone: '' },
  ])
  const [notes, setNotes] = useState('')
  const [surveyType, setSurveyType] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (defaultProjectId && projects.some((project) => project.id === defaultProjectId)) {
      setProjectId(defaultProjectId)
    } else if (!projects.some((project) => project.id === projectId)) {
      setProjectId(projects[0]?.id ?? '')
    }
  }, [defaultProjectId, projectId, projects])

  const selectedProject = projects.find((project) => project.id === projectId)
  const searchTerm = projectSearch.trim().toLocaleLowerCase()
  const matchingProjects = projects.filter((project) =>
    [
      project.projectNumber,
      project.brandNameSnapshot,
      project.mallNameSnapshot,
      project.floor,
      project.shopNumber,
      project.mallCity,
      project.mallAddress,
      project.mallContactName,
      project.mallContactPosition,
      project.mallContactPhone,
      project.mallContactEmail,
      project.openingDate,
      project.initialArea?.toString(),
      project.measuredArea?.toString(),
    ].some((value) => value?.toLocaleLowerCase().includes(searchTerm) ?? false),
  )
  const visibleProjects = selectedProject &&
      !matchingProjects.some((project) => project.id === selectedProject.id)
    ? [selectedProject, ...matchingProjects]
    : matchingProjects

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setIsSaving(true)
    try {
      const record = await createSurveyWorkOrder({
        projectId,
        surveyType,
        plannedSurveyDate: null,
        notes: notes || null,
        firstVisitPlannedDate,
        firstVisitPersonnel,
      })
      setFirstVisitPlannedDate('')
      setFirstVisitPersonnel([{ name: '', phone: '' }])
      setNotes('')
      await onCreated(record)
    } catch (submitError: unknown) {
      setError(getErrorMessage(submitError))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="panel survey-create-panel">
      <div className="panel-heading survey-create-heading">
        <div><p className="eyebrow">New survey</p><h2 id="create-survey-title">Create survey</h2></div>
        <button
          aria-label="Close create survey dialog"
          className="button button-secondary button-small"
          onClick={onCancel}
          type="button"
        >
          Close
        </button>
      </div>
      {projects.length === 0 ? (
        <p className="timeline-empty">No accessible projects are available for survey work.</p>
      ) : (
        <form className="survey-form" onSubmit={(event) => void submit(event)}>
          <div className="field-grid field-grid-2">
            <label className="field">
              Search projects
              <input
                autoComplete="off"
                autoFocus
                disabled={isSaving}
                onChange={(event) => setProjectSearch(event.target.value)}
                placeholder="Project number, brand, mall, address or contact"
                type="search"
                value={projectSearch}
              />
            </label>
            <label className="field">
              Project
              <select
                disabled={isSaving}
                onChange={(event) => setProjectId(event.target.value)}
                required
                value={projectId}
              >
                {visibleProjects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.projectNumber} · {project.brandNameSnapshot} · {project.mallNameSnapshot}
                  </option>
                ))}
              </select>
            </label>
            {selectedProject && <ProjectSummaryCard project={selectedProject} />}
            <label className="field">
              Visit type
              <select
                disabled={isSaving}
                onChange={(event) => setSurveyType(event.target.value)}
                value={surveyType}
                required
              >
                <option value="">Select visit type</option>
                {surveyTypes.map((type) => (
                  <option key={type} value={type}>{visitTypeLabel(type)}</option>
                ))}
              </select>
            </label>
            <label className="field">
              First visit planned date
              <input
                disabled={isSaving}
                onChange={(event) => setFirstVisitPlannedDate(event.target.value)}
                required
                type="date"
                value={firstVisitPlannedDate}
              />
            </label>
            <label className="field">
              Work order notes
              <textarea
                disabled={isSaving}
                onChange={(event) => setNotes(event.target.value)}
                value={notes}
              />
            </label>
          </div>
          {selectedProject?.hasNonCancelledWorkOrder && (
            <p className="inline-note">
              This project already has a survey work order. A replacement can only be created after cancellation.
            </p>
          )}
          <p className="inline-note">
            The work order is timestamped automatically when created. Enter the measurement date on its first visit.
          </p>
          <PersonnelFields
            disabled={isSaving}
            personnel={firstVisitPersonnel}
            setPersonnel={setFirstVisitPersonnel}
          />
          <button
            className="button button-primary"
            disabled={isSaving || !projectId || !firstVisitPlannedDate || selectedProject?.hasNonCancelledWorkOrder}
            type="submit"
          >
            Create survey work order
          </button>
          {error && <p className="inline-error" role="alert">{error}</p>}
        </form>
      )}
    </section>
  )
}

export default function SurveyWorkspacePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { workOrderId } = useParams<{ workOrderId: string }>()
  const navigate = useNavigate()
  const { user } = useIdentity()
  const [workspace, setWorkspace] = useState<SurveyWorkspace | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false)
  const [expandedWorkOrderIds, setExpandedWorkOrderIds] = useState<Set<string>>(
    () => readExpandedWorkOrders(user?.id),
  )
  const createSurveyButtonRef = useRef<HTMLButtonElement>(null)
  const projectId = searchParams.get('projectId') ?? ''
  const surveyType = searchParams.get('surveyType') ?? ''
  const status = searchParams.get('status') ?? ''
  const search = searchParams.get('search') ?? ''

  useEffect(() => {
    if (!user?.id) return
    try {
      sessionStorage.setItem(
        surveyExpansionStorageKey(user.id),
        JSON.stringify([...expandedWorkOrderIds]),
      )
    } catch (error) {
      console.warn('Unable to save survey expansion state.', error)
    }
  }, [expandedWorkOrderIds, user?.id])

  const loadWorkspace = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      setWorkspace(await fetchSurveyWorkspace({
        projectId: projectId || undefined,
        surveyType: surveyType || undefined,
        status: status || undefined,
        search: search || undefined,
      }))
    } catch (loadError: unknown) {
      setError(getErrorMessage(loadError))
    } finally {
      setIsLoading(false)
    }
  }, [projectId, search, status, surveyType])

  useEffect(() => {
    void loadWorkspace()
  }, [loadWorkspace])

  useEffect(() => {
    if (!workOrderId || !workspace?.workOrders.some(({ workOrder }) => workOrder.id === workOrderId)) return
    setExpandedWorkOrderIds((current) => current.has(workOrderId)
      ? current
      : new Set(current).add(workOrderId))
  }, [workOrderId, workspace])

  useEffect(() => {
    if (!isCreateDialogOpen) return

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsCreateDialogOpen(false)
        createSurveyButtonRef.current?.focus()
      }
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [isCreateDialogOpen])

  function closeCreateDialog() {
    setIsCreateDialogOpen(false)
    createSurveyButtonRef.current?.focus()
  }

  function updateFilter(key: string, value: string) {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    setSearchParams(next)
  }

  function toggleWorkOrderExpansion(workOrderId: string) {
    setExpandedWorkOrderIds((current) => {
      const next = new Set(current)
      if (next.has(workOrderId)) next.delete(workOrderId)
      else next.add(workOrderId)
      return next
    })
  }

  async function handleCreated(record: SurveyWorkspaceRecord) {
    setWorkspace((current) => current && {
      ...current,
      projects: current.projects.map((project) =>
        project.id === record.projectId
          ? { ...project, hasUnfinishedWorkOrder: true, hasNonCancelledWorkOrder: true }
          : project),
      workOrders: [
        record,
        ...current.workOrders.filter((item) => item.workOrder.id !== record.workOrder.id),
      ],
    })
    setSearchParams(new URLSearchParams())
    closeCreateDialog()
  }

  const isWorkOrderDetailPage = Boolean(workOrderId)
  const selectedWorkOrder = workspace?.workOrders.find(({ workOrder }) => workOrder.id === workOrderId)
  const workOrdersToShow = isWorkOrderDetailPage
    ? selectedWorkOrder ? [selectedWorkOrder] : []
    : workspace?.workOrders.filter(({ workOrder }) => expandedWorkOrderIds.has(workOrder.id)) ?? []

  return (
    <div className="stitch-surveys-page">
      {!isWorkOrderDetailPage && <header className="stitch-register-title-row survey-sticky-heading">
        <div>
          <RegisterTitle title="Surveys" count={workspace?.workOrders.length} as="h2" />
        </div>
        <div className="stitch-register-create">
          <button
            aria-label="Create survey"
            className="button button-primary"
            disabled={!workspace || isLoading}
            onClick={() => setIsCreateDialogOpen(true)}
            ref={createSurveyButtonRef}
            type="button"
          >
            <span aria-hidden="true">＋</span> Create Work Order
          </button>
          <small>Starts with Project selection · Permission-aware</small>
          <button
            className="visually-hidden"
            disabled={!workspace?.workOrders.some((record) =>
              expandedWorkOrderIds.has(record.workOrder.id))}
            onClick={() => setExpandedWorkOrderIds(new Set())}
            type="button"
          >
            Collapse all
          </button>
        </div>
      </header>}

      {isLoading && !workspace && <section className="panel state-block">Loading accessible projects…</section>}
      {isCreateDialogOpen && workspace && (
        <div
          className="survey-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeCreateDialog()
          }}
        >
          <div
            aria-labelledby="create-survey-title"
            aria-modal="true"
            className="survey-create-dialog"
            onKeyDown={(event) => {
              if (event.key !== 'Tab') return

              const focusable = event.currentTarget.querySelectorAll<HTMLElement>(
                'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]',
              )
              const first = focusable.item(0)
              const last = focusable.item(focusable.length - 1)

              if (!first || !last) {
                event.preventDefault()
                event.currentTarget.focus()
              } else if (first === last) {
                event.preventDefault()
                first.focus()
              } else if (event.shiftKey && document.activeElement === first) {
                event.preventDefault()
                last.focus()
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault()
                first.focus()
              }
            }}
            role="dialog"
            tabIndex={-1}
          >
            <CreateWorkOrderForm
              defaultProjectId={projectId}
              onCancel={closeCreateDialog}
              onCreated={handleCreated}
              projects={workspace.projects}
            />
          </div>
        </div>
      )}

      {!isWorkOrderDetailPage && <section className="stitch-filter-card" aria-label="Search and Filters">
        <div className="stitch-search-field">
          <span aria-hidden="true">⌕</span>
          <input
            onChange={(event) => updateFilter('search', event.target.value)}
            placeholder="Search by Survey Work Order Number, Project Number, Brand, or Mall..."
            type="search"
            value={search}
          />
        </div>
        <div className="stitch-filter-grid">
          <label className="field">
            <span>Work Order Status</span>
            <select onChange={(event) => updateFilter('status', event.target.value)} value={status}>
              <option value="">All Work Order Statuses</option>
              {workOrderStatuses.map((value) => <option key={value} value={value}>{displayValue(value)}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Visit Type</span>
            <select onChange={(event) => updateFilter('surveyType', event.target.value)} value={surveyType}>
              <option value="">All Visit Types</option>
              {surveyTypes.map((type) => <option key={type} value={type}>{visitTypeLabel(type)}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Project Number</span>
            <select onChange={(event) => updateFilter('projectId', event.target.value)} value={projectId}>
              <option value="">All Projects</option>
              {(workspace?.projects ?? []).map((project) => (
                <option key={project.id} value={project.id}>
                  {project.projectNumber} · {project.brandNameSnapshot}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>}

      <section className="stitch-data-card" aria-label="Survey Work Orders Register">
        {workspace?.canOverrideResponsibleDesigner && (
          <div className="state-block">Development mode: administrator survey confirmation override is active.</div>
        )}
        {isLoading && <div className="state-block">Loading survey records…</div>}
        {error && <div className="alert alert-error" role="alert"><strong>Survey records could not be loaded</strong><p>{error}</p></div>}
        {!isWorkOrderDetailPage && !isLoading && !error && workspace?.workOrders.length === 0 && (
          <p className="timeline-empty">No survey work orders match these filters.</p>
        )}
        {isWorkOrderDetailPage && !isLoading && !error && !selectedWorkOrder && (
          <div className="empty-state compact-empty">
            <h2>Survey work order not found</h2>
            <p>This work order is unavailable or outside your assigned-project access.</p>
            <Link className="button button-secondary button-small" to="/surveys">Return to Surveys Register</Link>
          </div>
        )}
        {!isWorkOrderDetailPage && !isLoading && !error && Boolean(workspace?.workOrders.length) && (
          <div className="stitch-table-scroll" role="region" aria-label="Scrollable Survey Work Orders table" tabIndex={0}>
            <table className="stitch-survey-table">
              <thead>
                <tr>
                  <th>Project Number</th>
                  <th>Survey Work Order Number</th>
                  <th>Work Order Status</th>
                  <th>Current / Next Visit</th>
                  <th>Visit Status</th>
                  <th>Planned Date</th>
                  <th>Survey Personnel</th>
                  <th>Measurement Report Readiness</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {workspace!.workOrders.map((record) => {
                  const activeVisit = record.workOrder.visits.find((visit) =>
                    visit.status === 'InProgress' || visit.status === 'Planned')
                  const nextVisit = record.workOrder.visits.at(
                    Math.min(record.workOrder.visits.length, (activeVisit
                      ? record.workOrder.visits.indexOf(activeVisit) + 1
                      : record.workOrder.visits.length)))
                  const openId = record.workOrder.id
                  return (
                    <tr key={openId}>
                      <td><strong>{record.projectNumber}</strong></td>
                      <td><button
                        aria-label={`${record.projectNumber}_${String(record.workOrder.surveyNumber).padStart(3, '0')}_site_survey`}
                        aria-expanded={expandedWorkOrderIds.has(openId)}
                        className="stitch-table-link"
                        onClick={() => toggleWorkOrderExpansion(openId)}
                        type="button"
                      >
                        SWO-{String(record.workOrder.surveyNumber).padStart(3, '0')}
                        <span className="visually-hidden survey-work-order-summary">
                          <strong>{record.projectNumber}_{String(record.workOrder.surveyNumber).padStart(3, '0')}_site_survey</strong>
                          <span>{visitTypeLabel(record.workOrder.surveyType)}</span>
                          <span className="survey-work-order-summary-created">Created: {formatDateTime(record.workOrder.createdAt)}</span>
                          <span className="survey-work-order-summary-designer">Designer: {workspace!.projects.find((project) => project.id === record.projectId)?.responsibleDesignerName ?? 'Not assigned'}</span>
                          <span className="survey-work-order-summary-progress">Progress: {currentSurveyNode(record.workOrder).label}</span>
                        </span>
                      </button></td>
                      <td><span className={`survey-status survey-status--${record.workOrder.status.toLowerCase()}`}>{displayValue(record.workOrder.status)}</span></td>
                      <td>
                        <div>{activeVisit ? `Visit ${record.workOrder.visits.indexOf(activeVisit) + 1}` : record.workOrder.visits.length ? `${record.workOrder.visits.length} Visit(s)` : 'No Visit'}</div>
                        {nextVisit && <small>Next: Visit {record.workOrder.visits.indexOf(nextVisit) + 1}</small>}
                      </td>
                      <td>{activeVisit ? displayValue(activeVisit.status) : record.workOrder.status === 'Completed' ? 'Completed' : '—'}</td>
                      <td>{activeVisit ? formatDate(activeVisit.plannedDate) : '—'}</td>
                      <td>{activeVisit?.personnel.map((person) => person.name).join(', ') || '—'}</td>
                      <td>{record.workOrder.finalSurveyReportFile ? 'Uploaded' : 'Missing'}</td>
                      <td className="stitch-table-actions">
                        <Link to={`/surveys/work-orders/${openId}`}>Open Work Order</Link>
                        <span>·</span>
                        <Link to={`/projects/${record.projectId}`}>Open Project</Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {!isLoading && !error && workspace && workOrdersToShow
          .map((record) => (
            <SurveyWorkOrderCard
              canConfirm={Boolean(workspace.canOverrideResponsibleDesigner || (
                user?.jobPositionCode === 'DESIGNER' &&
                user.id === workspace.projects.find((project) => project.id === record.projectId)?.responsibleDesignerId
              ))}
              expanded
              key={record.workOrder.id}
              onRefresh={loadWorkspace}
              onToggleExpanded={() => isWorkOrderDetailPage
                ? navigate(`/surveys?projectId=${record.projectId}`)
                : toggleWorkOrderExpansion(record.workOrder.id)}
              project={workspace.projects.find((project) => project.id === record.projectId)}
              record={record}
            />
          ))}
        {!isWorkOrderDetailPage && !isLoading && !error && workspace && (
          <footer className="survey-results-footer">
            Showing {workspace.workOrders.length} of {workspace.workOrders.length}
          </footer>
        )}
      </section>
    </div>
  )
}
