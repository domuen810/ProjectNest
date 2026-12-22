import ProjectTabs, { projectLinks } from '../../components/ProjectTabs'
import FileName, { isImageFile } from '../../components/FileName'
import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  confirmSurveyVisit, deleteSurveyFile, downloadSurveyFile, fetchSurveyWorkOrder, fetchSurveyWorkspace, getErrorMessage,
  saveSurveySourceArchive, surveyFileDownloadUrl, transitionSurvey, uploadSurveyFile,
} from '../../lib/api'
import { formatDateTime } from '../../lib/format'
import { confirmWorkspaceAction, dismissWorkspaceMenus } from '../../lib/popupDismissal'
import type { SurveyProjectOption, SurveyVisit, SurveyWorkspace, SurveyWorkspaceRecord, TimelineStoredFile } from '../../types'
import { useIdentity } from '../identity/IdentityContext'
import SurveyEditor from './SurveyEditor'
import { surveyNumber, surveyPackCategories, surveyPreviewUrl, visitResultsCategories, visitTypeLabel } from './surveyTypes'

const card = 'bg-surface-container-lowest border border-outline-variant rounded-xl'
const button = 'px-3 py-1.5 rounded-xl border border-outline-variant text-label-lg font-label-lg hover:bg-surface-container disabled:opacity-50 disabled:cursor-not-allowed'
const fileAction = button + ' inline-flex items-center gap-1.5'
const primary = 'px-4 py-2 rounded-xl bg-primary text-on-primary text-label-lg font-label-lg enabled:hover:bg-[#dc2626] enabled:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed'
const badge = 'inline-flex items-center px-2.5 py-1 rounded-lg text-label-md font-label-md bg-surface-container-low border border-outline-variant'
const blue = 'text-label-md font-label-md px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/80'
const small = 'text-body-sm font-body-sm text-on-surface-variant'
const fileSections = {
  SurveyPack: {
    title: 'Survey Pack',
    slug: 'survey-pack',
    files: surveyPackCategories,
    upload: surveyPackCategories,
  },
  VisitResults: {
    title: 'Visit Results',
    slug: 'visit-results',
    files: visitResultsCategories,
    upload: { ...visitResultsCategories, VisitReport: 'Visit Report' },
  },
}
type VisitFileSection = keyof typeof fileSections

function unfinished(visit: SurveyVisit) {
  return visit.status === 'Planned' || visit.status === 'InProgress'
}
function status(value: string) {
  return value === 'InProgress' ? 'In Progress' : value
}

function VisitInfo({ visit, project }: { visit: SurveyVisit; project?: SurveyProjectOption }) {
  const address = [project?.mallAddress, project?.mallCity].filter(Boolean).join(', ')
  const contact = [project?.mallContactName, project?.mallContactPosition].filter(Boolean).join(' · ')
  const confirmation = [
    visit.confirmedByDesignerName,
    visit.confirmedAt && formatDateTime(visit.confirmedAt),
  ].filter(Boolean).join(' · ')
  const fields = [
    ['Planned Date', visit.plannedDate],
    ['Actual Visit Date', visit.actualVisitDate],
    ['Survey Personnel', visit.personnel.map(person => [person.name, person.phone].filter(Boolean).join(' — ')).join('\n')],
    ['Mall Address', address],
    ['Mall Contact', [contact, project?.mallContactPhone, project?.mallContactEmail].filter(Boolean).join('\n')],
  ]
  if (visit.findings) fields.push(['Findings', visit.findings])
  if (visit.noResultReason && visit.noResultReason.trim() !== visit.notes?.trim()) {
    fields.push(['No Result Reason', visit.noResultReason])
  }
  if (confirmation) fields.push(['Confirmation', confirmation])
  return <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-body-md">
    {fields.map(([label, value]) => <div key={label} className={label === 'Mall Contact' ? 'sm:col-span-2' : ''}>
      <dt className={small}>{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap break-words">{value || '—'}</dd>
    </div>)}
  </dl>
}

function ActionMenu({ id, label, groupLabel, items, caption = 'Actions', icon, disabled, openOnHover = true }: {
  id: string; label: string; groupLabel: string; caption?: string; icon?: string
  disabled?: boolean; openOnHover?: boolean
  items: { label: string; disabled?: boolean; onSelect: () => void }[]
}) {
  const [openMode, setOpenMode] = useState<'hover' | 'click' | null>(null)
  const expanded = openMode !== null
  const actions = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!expanded || !actions.current) return
    const menu = actions.current
    const doc = menu.ownerDocument
    const dismiss = (event: Event) => { if (!menu.contains(event.target as Node)) setOpenMode(null) }
    doc.addEventListener('click', dismiss, true)
    doc.addEventListener(dismissWorkspaceMenus, dismiss)
    return () => {
      doc.removeEventListener('click', dismiss, true)
      doc.removeEventListener(dismissWorkspaceMenus, dismiss)
    }
  }, [expanded])

  return (
    <div className="relative w-fit" ref={actions}
      onPointerEnter={event => {
        if (openOnHover && !disabled && event.pointerType === 'mouse') setOpenMode(mode => mode ?? 'hover')
      }}
      onPointerLeave={event => {
        if (event.pointerType === 'mouse' && !event.currentTarget.querySelector(':focus-visible')) {
          setOpenMode(mode => mode === 'hover' ? null : mode)
        }
      }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpenMode(null) }}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          trigger.current?.focus()
          setOpenMode(null)
        }
      }}>
      <button type="button" ref={trigger} className={button + ' flex items-center gap-1.5'} disabled={disabled}
        aria-label={label} aria-expanded={expanded} aria-controls={id} onClick={() => setOpenMode(mode => mode === 'click' ? null : 'click')}>
        {icon && <span aria-hidden="true" className="material-symbols-outlined text-[18px]">{icon}</span>}
        {caption} <span aria-hidden="true" className="material-symbols-outlined">{expanded ? 'expand_less' : 'expand_more'}</span>
      </button>
      <div id={id} role="group" aria-label={groupLabel} hidden={!expanded}
        className="absolute left-0 top-full z-20 w-max min-w-40 pt-1">
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-1 shadow-lg">
          {items.map(item => <button type="button" key={item.label} disabled={item.disabled}
            className="block w-full rounded-lg px-3 py-2 text-left text-label-lg font-label-lg disabled:text-gray-400 disabled:cursor-not-allowed"
            onClick={() => { trigger.current?.focus(); setOpenMode(null); item.onSelect() }}>{item.label}</button>)}
        </div>
      </div>
    </div>
  )
}

function RemoveSurveyFileButton({ file, busy, onDelete }: {
  file: TimelineStoredFile; busy: boolean; onDelete: (file: TimelineStoredFile) => void
}) {
  const label = `Delete ${file.originalFileName}`
  return <button type="button" className="survey-file-remove" disabled={busy} aria-label={label} title={label}
    onClick={() => onDelete(file)}>
    <span aria-hidden="true" className="material-symbols-outlined text-[16px]">close</span>
  </button>
}

function SourceFileCategory({ title, files, busy, onDownload, onDelete }: {
  title: string
  files: TimelineStoredFile[]
  busy: boolean
  onDownload: (files: TimelineStoredFile[]) => void
  onDelete?: (file: TimelineStoredFile) => void
}) {
  const [selected, setSelected] = useState<string[] | null>(null)
  const category = useRef<HTMLElement>(null)
  const selecting = selected !== null
  const selectedFiles = selecting ? files.filter(file => selected.includes(file.id)) : []

  useEffect(() => {
    if (!selecting || !category.current) return
    const section = category.current
    const doc = section.ownerDocument
    const dismiss = () => setSelected(null)
    function dismissOnOutsideClick(event: Event) {
      const target = event.target as Element | null
      if (!section.contains(target) && !target?.closest?.('dialog[open]')) dismiss()
    }
    doc.addEventListener('click', dismissOnOutsideClick, true)
    doc.addEventListener(dismissWorkspaceMenus, dismiss)
    return () => {
      doc.removeEventListener('click', dismissOnOutsideClick, true)
      doc.removeEventListener(dismissWorkspaceMenus, dismiss)
    }
  }, [selecting])

  return <section ref={category} aria-label={title} className="rounded-lg border border-outline-variant bg-surface-container-low p-3.5 space-y-2"
    onKeyDown={event => {
      if (event.key === 'Escape' && !event.defaultPrevented) setSelected(null)
    }}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h5 className="text-label-md uppercase text-on-surface-variant">{title}</h5>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={fileAction} disabled={busy || (selecting && selectedFiles.length === 0)}
          onClick={() => {
            if (!selecting) {
              setSelected([])
              return
            }
            setSelected(null)
            onDownload(selectedFiles)
          }} aria-label={selecting ? 'Download selected files' : `Download category: ${title}`}>
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">download</span>
          {selecting ? 'Download Selected' : 'Download'}
        </button>
      </div>
    </div>
    <ul className="divide-y divide-outline-variant">
      {files.map(file => {
        const image = isImageFile(file.originalFileName, file.contentType)
        const label = <FileName name={file.originalFileName} contentType={file.contentType}
          previewUrl={surveyFileDownloadUrl(file.id)} />
        const checkbox = selecting && <input type="checkbox" disabled={busy} checked={selected.includes(file.id)}
          aria-label={file.originalFileName} onChange={event =>
            setSelected(event.target.checked ? [...selected, file.id] : selected.filter(id => id !== file.id))}
        />
        const rowClass = 'flex min-w-0 flex-1 items-center gap-3 px-2 py-2.5 text-body-sm'
        return <li key={file.id} className="survey-file-row flex items-center gap-2 pr-2">
          {selecting && !image
            ? <label className={rowClass + ' cursor-pointer rounded-lg hover:bg-surface-container-high'}>{checkbox}{label}</label>
            : <div className={rowClass}>{checkbox}{label}</div>}
          {onDelete && <RemoveSurveyFileButton file={file} busy={busy} onDelete={onDelete} />}
        </li>
      })}
    </ul>
  </section>
}

function VisitActions({ visit, sequence, disabled, waiting, canConfirm, onEdit, onCancel, onComplete }: {
  visit: SurveyVisit; sequence: number; disabled: boolean; waiting: boolean; canConfirm: boolean
  onEdit: () => void
  onCancel: () => void
  onComplete: (hasMeasurementResult: boolean, noResultReason: string | null) => void
}) {
  const [action, setAction] = useState<'Cancel' | 'Complete' | null>(null)
  const [outcome, setOutcome] = useState<'with-results' | 'without-results' | null>(null)
  const [reason, setReason] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const completeDisabled = disabled || !canConfirm || waiting
  const canSubmit = !completeDisabled && (
    outcome === 'with-results' ? !!visit.actualVisitDate : outcome === 'without-results' && !!reason.trim()
  )

  useEffect(() => {
    if (!action) return
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [action])

  return <>
    <ActionMenu id="visit-actions" label="Actions" groupLabel="Visit actions" items={[
      { label: 'Edit Visit', disabled, onSelect: onEdit },
      { label: 'Cancel Visit', disabled, onSelect: () => setAction('Cancel') },
      { label: 'Complete Visit', disabled: completeDisabled, onSelect: () => {
        setOutcome(null)
        setReason('')
        setAction('Complete')
      } },
    ]} />
    {action && <dialog ref={dialog} aria-labelledby="visit-action-title" onCancel={() => setAction(null)}
      className="m-auto w-[min(460px,94vw)] max-w-none rounded-2xl bg-surface-container-lowest text-on-surface shadow-xl backdrop:bg-black/35 p-6">
      <form className="space-y-4" onSubmit={event => {
        event.preventDefault()
        if (action === 'Cancel' && !disabled) {
          setAction(null)
          onCancel()
        } else if (action === 'Complete' && canSubmit) {
          setAction(null)
          onComplete(outcome === 'with-results', outcome === 'without-results' ? reason.trim() : null)
        }
      }}>
        <h3 id="visit-action-title" className="text-title-lg font-title-lg">
          {action} Visit {sequence}{action === 'Cancel' ? '?' : ''}
        </h3>
        <p className={small}>{visitTypeLabel(visit.surveyType)} · {visit.plannedDate}</p>
        {action === 'Cancel' ? <p className={small}>This visit will be cancelled and can no longer be edited.</p> :
          <fieldset className="space-y-2">
            <legend className="mb-2 text-body-sm font-semibold">Measurement result</legend>
            <label className="flex items-center gap-3 rounded-xl border border-outline-variant px-3 py-2.5">
              <input type="radio" name="visit-outcome" checked={outcome === 'with-results'} onChange={() => setOutcome('with-results')} />
              Results obtained
            </label>
            <label className="flex items-center gap-3 rounded-xl border border-outline-variant px-3 py-2.5">
              <input type="radio" name="visit-outcome" checked={outcome === 'without-results'} onChange={() => setOutcome('without-results')} />
              No results obtained
            </label>
            {outcome === 'with-results' && !visit.actualVisitDate &&
              <p className={small}>Enter the actual visit date in Edit Visit before completing with results.</p>}
            {outcome === 'without-results' && <label className="block text-body-sm">Reason
              <textarea required rows={3} value={reason} onChange={event => setReason(event.target.value)}
                className="mt-1 block w-full rounded-xl border border-outline-variant p-2.5" />
            </label>}
          </fieldset>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" className={button} onClick={() => setAction(null)}>Back</button>
          <button type="submit" className={primary} disabled={action === 'Cancel' ? disabled : !canSubmit}>
            {action === 'Complete' ? 'Complete Visit' : 'Confirm'}
          </button>
        </div>
      </form>
    </dialog>}
  </>
}

export default function SurveyPreview() {
  const { workOrderId } = useParams()
  const params = new URLSearchParams(useLocation().search)
  const id = workOrderId === 'preview' ? params.get('workOrderId') : workOrderId
  const projectId = !id && workOrderId === 'preview' ? params.get('projectId') : null
  const [workspace, setWorkspace] = useState<SurveyWorkspace>()
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!id && !projectId) return
    const controller = new AbortController()
    setError('')
    fetchSurveyWorkspace(projectId ? { projectId } : {}, controller.signal).then(data => {
      if (!controller.signal.aborted) setWorkspace(data)
    }).catch(reason => {
      if (!controller.signal.aborted) setError(getErrorMessage(reason))
    })
    return () => controller.abort()
  }, [id, projectId, retry])

  if ((id || projectId) && !error && !workspace) return <p role="status">Loading survey work order…</p>
  const orders = projectId ? workspace?.workOrders
    .filter(item => item.projectId === projectId)
    .sort((a, b) => b.workOrder.surveyNumber - a.workOrder.surveyNumber) : undefined
  const record = orders
    ? orders.find(item => !['Completed', 'Cancelled'].includes(item.workOrder.status)) ?? orders[0]
    : workspace?.workOrders.find(item => item.workOrder.id === id)
  if (projectId && orders?.length === 0) {
    return <Navigate replace to={'/surveys?projectId=' + encodeURIComponent(projectId)} />
  }
  if (!workspace || !record) return <section className={card + ' p-6 space-y-4'}>
    <p role="alert">{error || (id ? 'This work order is unavailable.' : 'Select a survey work order.')}</p>
    {error && <button className={button} onClick={() => setRetry(retry + 1)}>Retry</button>}
  </section>
  return <OrderDetail key={record.workOrder.id} workspace={workspace} initial={record} edit={params.get('edit') === '1'} />
}

function OrderDetail({ workspace, initial, edit }: {
  workspace: SurveyWorkspace; initial: SurveyWorkspaceRecord; edit: boolean
}) {
  const { user } = useIdentity()
  const surface = useRef<HTMLElement>(null)
  const navigate = useNavigate()
  const [record, setRecord] = useState(initial)
  const order = record.workOrder
  const project = workspace.projects.find(item => item.id === record.projectId)
  const canManage = project?.canManageSurveys === true
  const canConfirm = canManage && (workspace.canOverrideResponsibleDesigner ||
    (user?.jobPositionCode === 'DESIGNER' && user.id === project?.responsibleDesignerId))
  const orderHistory = workspace.workOrders.filter(item => item.projectId === record.projectId)
    .map(item => item.workOrder.id === order.id ? record : item)
    .sort((left, right) => right.workOrder.surveyNumber - left.workOrder.surveyNumber)
  const currentVisit = order.visits.find(unfinished)
  const [expandedVisitId, setExpandedVisitId] = useState(currentVisit?.id ?? order.visits.at(-1)?.id)
  const visit = order.visits.find(item => item.id === expandedVisitId)
  const sequence = visit ? order.visits.indexOf(visit) + 1 : 0
  const active = ['Planned', 'InProgress'].includes(order.status)
  const paused = order.status === 'Paused'
  const canEditVisit = canManage && active && visit && unfinished(visit)
  const waiting = canEditVisit && visit.id !== currentVisit?.id
  const [editor, setEditor] = useState<'add' | 'order' | 'visit' | null>(
    canManage && edit && order.status === 'Planned' ? 'order' : edit && canEditVisit ? 'visit' : null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const sourceFileInput = useRef<HTMLInputElement>(null)
  const uploadCategory = useRef<string | null>(null)
  const number = surveyNumber(order.surveyNumber)
  const { Overview: projectUrl, Surveys } = projectLinks(record.projectId, order.id)
  const orderPath = '/surveys/work-orders/' + order.id
  const visitPath = orderPath + '/visits/' + visit?.id
  const latestType = order.visits.at(-1)?.surveyType ?? order.surveyType

  const finalReport = order.finalSurveyReportFile
  const closedVisits = order.visits.filter(item => !unfinished(item)).length
  const readyToComplete = active && !!finalReport && order.visits.length > 0 && !currentVisit
  const completionHint = paused ? 'Resume the work order to continue.' :
    canConfirm && !finalReport ? 'To complete the work order, upload the final report.' : null
  const changesPending = busy

  const waitingForStart = active && currentVisit?.status === 'Planned'
  useEffect(() => {
    if (!waitingForStart || changesPending || editor) return

    const controller = new AbortController()
    const timer = window.setInterval(async () => {
      try {
        const updated = await fetchSurveyWorkOrder(order.id, controller.signal)
        if (!controller.signal.aborted) setRecord(updated)
      } catch {
        // Retry on the next interval without interrupting the open work order.
      }
    }, 60_000)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [waitingForStart, changesPending, editor, order.id])

  function saved(updated: SurveyWorkspaceRecord) {
    if (editor === 'add') setExpandedVisitId(updated.workOrder.visits.at(-1)?.id)
    setRecord(updated)
    setEditor(null)
    setError('')
  }

  async function run(action: () => Promise<SurveyWorkspaceRecord | void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const updated = await action()
      if (updated) saved(updated)
    } catch (reason) {
      setError(getErrorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  async function transition(path: string, confirmation?: { title: string; message: string }) {
    if (!confirmation || await confirmWorkspaceAction(surface.current?.ownerDocument ?? document,
      confirmation.title, confirmation.message, confirmation.title)) {
      void run(() => transitionSurvey(path))
    }
  }

  const workOrderActions = [
    ...(order.status === 'Planned' ? [{ label: 'Edit Work Order', disabled: busy, onSelect: () => setEditor('order') }] : []),
    { label: paused ? 'Resume Work Order' : 'Pause Work Order', disabled: busy,
      onSelect: () => void transition(orderPath + (paused ? '/resume' : '/pause')) },
    { label: 'Cancel Work Order', disabled: busy, onSelect: () => void transition(orderPath + '/cancel', {
      title: 'Cancel Work Order', message: 'The work order and unfinished visits will be cancelled.',
    }) },
    ...(canConfirm ? [{ label: 'Complete Work Order', disabled: busy || !readyToComplete,
      onSelect: () => void transition(orderPath + '/complete', {
        title: 'Complete Work Order', message: 'No further visits can be added.',
      }) }] : []),
  ]

  function upload(title: string, path: string, label = title) {
    return <label className={fileAction + ' cursor-pointer focus-within:ring-1'}>
      <span aria-hidden="true" className="material-symbols-outlined text-[18px]">upload</span>
      {label}
      <input aria-label={title} className="sr-only" type="file" disabled={busy} onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) void run(() => uploadSurveyFile(path, file))
      }} />
    </label>
  }

  const sourceFilesUrl = '/api' + visitPath + '/source-files/download'

  function downloadSelectedFiles(key: string, files: TimelineStoredFile[]) {
    if (files.length === 1) {
      const [file] = files
      void run(() => downloadSurveyFile(file.id, file.originalFileName))
      return
    }
    if (files.length < 2 || !surface.current) return

    const query = new URLSearchParams({ category: key })
    for (const file of files) query.append('fileIds', file.id)
    const doc = surface.current.ownerDocument
    const link = doc.createElement('a')
    link.href = sourceFilesUrl + '?' + query.toString()
    link.download = ''
    doc.body.append(link)
    link.click()
    link.remove()
  }

  function downloadAllFiles(section: VisitFileSection) {
    const view = surface.current?.ownerDocument.defaultView
    if (view) {
      const archiveName = `${number}-visit-${sequence}-${fileSections[section].slug}.zip`
      void run(() => saveSurveySourceArchive(sourceFilesUrl + '?section=' + section, archiveName, view))
    }
  }

  async function removeFile(file: TimelineStoredFile, visitId?: string) {
    if (busy || !surface.current) return
    if (await confirmWorkspaceAction(surface.current.ownerDocument, 'Delete file?', file.originalFileName, 'Delete')) {
      void run(() => deleteSurveyFile(order.id, file.id, visitId))
    }
  }

  function renderVisitFiles(section: VisitFileSection, item: SurveyVisit) {
    const config = fileSections[section]
    const groups = Object.entries(config.files).map(([key, title]) => ({
      key, title, files: item.files.filter(file => file.category === key ||
        (key === 'SurveyFormTemplate' && file.category === 'SurveyForm')).map(({ file }) => file),
    })).filter(group => group.files.length > 0)
    const report = section === 'VisitResults' ? item.visitReportFile : null
    const onDelete = canManage && active ? (file: TimelineStoredFile) => void removeFile(file, item.id) : undefined

    return <section aria-label={config.title} className="space-y-4 border-t border-outline-variant pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-title-md font-title-md">{config.title}</h4>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && active && <ActionMenu id={config.slug + '-upload-categories'}
            label={`Upload to ${config.title}`} caption="Upload File" icon="upload"
            groupLabel={`${config.title} upload categories`} disabled={busy} openOnHover={false}
            items={Object.entries(config.upload).map(([key, title]) => ({
              label: title, disabled: busy, onSelect: () => {
                uploadCategory.current = key
                sourceFileInput.current?.click()
              },
            }))} />}
          {(groups.length > 0 || report) && <button type="button" className={fileAction} disabled={busy}
            aria-label={`Download all from ${config.title}`} onClick={() => downloadAllFiles(section)}>
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">download</span>
            Download All
          </button>}
        </div>
      </div>
      {groups.length === 0 && !report && <p className={small}>No files yet.</p>}
      {groups.map(({ key, title, files }) => <SourceFileCategory key={`${item.id}-${key}`} title={title} files={files}
        busy={busy} onDownload={selected => downloadSelectedFiles(key, selected)} onDelete={onDelete} />)}
      {report && <SourceFileCategory key={`${item.id}-report`} title="Visit Report" files={[report]}
        busy={busy} onDownload={selected => downloadSelectedFiles('VisitReport', selected)} onDelete={onDelete} />}
    </section>
  }

  const visitDetail = visit && <div className="p-4 sm:p-6 space-y-6 border-t border-outline-variant">
    {canEditVisit && <div className="space-y-3">
      <VisitActions key={visit.id} visit={visit} sequence={sequence} disabled={changesPending}
        waiting={!!waiting} canConfirm={canConfirm} onEdit={() => setEditor('visit')}
        onCancel={() => void transition(visitPath + '/cancel')}
        onComplete={(hasMeasurementResult, noResultReason) => void run(() =>
          confirmSurveyVisit(order.id, visit.id, { hasMeasurementResult, noResultReason }))} />
      {waiting && <p className={small}>Complete or cancel earlier visits to continue with this visit.</p>}
    </div>}
    <VisitInfo visit={visit} project={project} />
    {renderVisitFiles('SurveyPack', visit)}
    <dl>
      <dt className={small}>Notes</dt>
      <dd className="mt-1 text-body-sm whitespace-pre-wrap break-words">{visit.notes || '—'}</dd>
    </dl>
    {renderVisitFiles('VisitResults', visit)}
    {canManage && active && <input ref={sourceFileInput} type="file" hidden onChange={event => {
      const file = event.currentTarget.files?.[0]
      const key = uploadCategory.current
      event.currentTarget.value = ''
      uploadCategory.current = null
      if (file && key) {
        const path = key === 'VisitReport' ? visitPath + '/report' : visitPath + '/files/' + key
        void run(() => uploadSurveyFile(path, file))
      }
    }} />}
  </div>

  return <>
    <div className="space-y-3">
      <nav aria-label="Breadcrumb" className={'flex flex-wrap items-center gap-2 ' + small}>
        <a target="_top" href="/projects">Projects</a> / <a target="_top" href={projectUrl}>{record.projectNumber}</a> /
        <a target="_top" href={Surveys}>Surveys</a>
      </nav>
      <ProjectTabs projectId={record.projectId} active="Surveys" workOrderId={order.id} />
    </div>
    {error && <p role="alert" className="sticky top-2 z-10 rounded-xl bg-error-container text-on-error-container p-3">{error}</p>}
    <section ref={surface} aria-labelledby="survey-work-order-title" className={card + ' p-5 sm:p-6 space-y-5'}>
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="survey-work-order-title" className="workspace-record-title">Survey Work Order: {number}</h2>
            {canManage && (active || paused) && <ActionMenu id="work-order-actions" label="Work Order Actions"
              groupLabel="Work order actions" items={workOrderActions} />}
          </div>
          <p className={'flex flex-wrap items-center gap-x-2 gap-y-1 ' + small}>
            <span className="font-semibold text-on-surface">{record.projectNumber}</span>
            <span aria-hidden="true">·</span>
            <span>{record.brandNameSnapshot} · {record.mallNameSnapshot}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:items-end">
          <span className={order.status === 'InProgress' ? blue : badge}>{status(order.status)}</span>
          <p className={small}><strong className="text-on-surface tabular-nums">{closedVisits} of {order.visits.length}</strong> visits closed</p>
        </div>
      </header>
      <div className="space-y-4 border-t border-outline-variant pt-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <dl className="grid min-w-0 grow basis-full grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-3 lg:basis-0">
            <div>
              <dt className={small}>Latest Visit Type</dt>
              <dd className="mt-1 text-body-sm font-semibold">{visitTypeLabel(latestType)}</dd>
            </div>
            <div>
              <dt className={small}>Responsible Designer</dt>
              <dd className="mt-1 text-body-sm font-semibold">{project?.responsibleDesignerName || 'Unassigned'}</dd>
            </div>
            <div>
              <dt className={small}>Created</dt>
              <dd className="mt-1 text-body-sm">
                <time className="font-semibold" dateTime={order.createdAt}>{order.createdAt.slice(0, 10)}</time>
                {order.createdByName && <span className={'ml-1 ' + small}>· {order.createdByName}</span>}
              </dd>
            </div>
          </dl>
          {orderHistory.length > 1 && <div className="flex flex-wrap items-end gap-2">
            <label className={'flex flex-col gap-1 ' + small}>Work Order History
              <select className="rounded-xl border-outline-variant text-body-sm" value={order.id}
                disabled={changesPending} onChange={event => navigate(surveyPreviewUrl(event.target.value))}>
                {orderHistory.map(item => <option key={item.workOrder.id} value={item.workOrder.id}>
                  {surveyNumber(item.workOrder.surveyNumber)} · {status(item.workOrder.status)}
                </option>)}
              </select>
            </label>
          </div>}
        </div>
        {order.notes && <dl>
          <dt className={small}>Survey Requirements</dt>
          <dd className="mt-1 text-body-sm whitespace-pre-wrap break-words">{order.notes}</dd>
        </dl>}
      </div>
      <div className="flex flex-col gap-4 rounded-xl border border-outline-variant bg-surface-container-low p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className={finalReport ? small : 'text-body-md font-semibold'}>Final Survey Report</h3>
          {finalReport && <div className="survey-file-row mt-1 flex items-center gap-2 text-body-md font-semibold">
            <FileName name={finalReport.originalFileName} contentType={finalReport.contentType} previewUrl={surveyFileDownloadUrl(finalReport.id)} />
            {active && canConfirm && <RemoveSurveyFileButton file={finalReport} busy={busy} onDelete={file => void removeFile(file)} />}
          </div>}
        </div>
        {(finalReport || (active && canConfirm)) && <div className="flex shrink-0 flex-wrap items-center gap-2">
          {active && canConfirm && upload(finalReport ? 'Replace Final Report' : 'Upload Final Report', orderPath + '/final-report', finalReport ? 'Replace' : 'Upload')}
          {finalReport && <button type="button" className={fileAction} disabled={busy}
            aria-label="Download Final Report" title="Download Final Report"
            onClick={() => void run(() => downloadSurveyFile(finalReport.id, finalReport.originalFileName))}>
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">download</span>
            Download
          </button>}
        </div>}
      </div>
      {canManage && (active || paused) && completionHint && <p className={small}>{completionHint}</p>}
    </section>
    <section className={card + ' p-6 space-y-5'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-title-lg font-title-lg">Visit Sequence</h3>
        {canManage && <button className="px-3 py-1.5 rounded-xl border border-outline-variant text-label-lg font-label-lg transition-colors duration-150 enabled:hover:bg-[#dc2626] enabled:hover:border-[#dc2626] enabled:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={changesPending || !active} onClick={() => setEditor('add')}>+ Create Visit</button>}
      </div>
      {order.visits.map((item, index) => {
        const expanded = item.id === expandedVisitId
        const detailId = `visit-details-${item.id}`
        return <div key={item.id} className={'rounded-xl border ' + (expanded ? 'border-on-surface' : 'border-outline-variant')}>
          <button type="button" disabled={changesPending} aria-expanded={expanded} aria-controls={detailId}
            onClick={() => { setExpandedVisitId(expanded ? undefined : item.id); setError('') }}
            className={'block w-full text-left p-4 hover:bg-surface-container-low ' + (expanded
              ? 'rounded-t-xl bg-surface-container-low' : 'rounded-xl')}>
            <span className="flex flex-wrap justify-between items-center gap-2">
              <span className="text-title-md font-title-md">Visit {index + 1} — {visitTypeLabel(item.surveyType)}</span>
              <span className="flex items-center gap-2">
                <span className={unfinished(item) ? blue : badge}>{status(item.status)}</span>
                <span aria-hidden="true" className="material-symbols-outlined text-on-surface-variant">
                  {expanded ? 'expand_less' : 'expand_more'}
                </span>
              </span>
            </span>
            {!expanded && <span className={'mt-2 flex flex-wrap gap-x-5 gap-y-1 ' + small}>
              <span>Planned: {item.plannedDate}</span>
              {item.personnel.length > 0 && <span>{item.personnel.map(person => person.name).join(', ')}</span>}
              <span>Report: {item.visitReportFile ? 'Ready' : 'Missing'}</span>
            </span>}
          </button>
          <div id={detailId} hidden={!expanded}>{expanded && visitDetail}</div>
        </div>
      })}
    </section>
    {editor && <SurveyEditor workspace={workspace} target={editor === 'visit' && visit
      ? { mode: 'visit', record, visit } : { mode: editor === 'add' ? 'add' : 'order', record }}
      onClose={() => setEditor(null)} onSaved={saved} />}
  </>
}
