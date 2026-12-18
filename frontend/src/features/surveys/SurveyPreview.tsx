import ProjectTabs, { projectLinks } from '../../components/ProjectTabs'
import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useParams } from 'react-router-dom'
import {
  confirmSurveyVisit, downloadSurveyFile, fetchSurveyWorkspace, getErrorMessage,
  transitionSurvey, updateSurveyVisit, uploadSurveyFile,
} from '../../lib/api'
import type { SurveyProjectOption, SurveyVisit, SurveyWorkspace, SurveyWorkspaceRecord, TimelineStoredFile } from '../../types'
import { useIdentity } from '../identity/IdentityContext'
import SurveyEditor from './SurveyEditor'
import { surveyNumber, visitTypeLabel } from './surveyTypes'

const card = 'bg-surface-container-lowest border border-outline-variant rounded-xl'
const button = 'px-3 py-1.5 rounded-xl border border-outline-variant text-label-lg font-label-lg hover:bg-surface-container disabled:opacity-50 disabled:cursor-not-allowed'
const primary = 'px-4 py-2 rounded-xl bg-primary text-on-primary text-label-lg font-label-lg enabled:hover:bg-[#dc2626] enabled:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed'
const badge = 'inline-flex items-center px-2.5 py-1 rounded-lg text-label-md font-label-md bg-surface-container-low border border-outline-variant'
const blue = 'text-label-md font-label-md px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/80'
const small = 'text-body-sm font-body-sm text-on-surface-variant'
const categories: Record<string, string> = {
  SurveyRequirement: 'Survey Requirement Files', SitePhoto: 'Site Photos', MeasurementSketch: 'Measurement Sketches',
  MallProvidedFile: 'Mall Provided Files', SurveyForm: 'Survey Forms', Other: 'Other',
}
function unfinished(visit: SurveyVisit) {
  return visit.status === 'Planned' || visit.status === 'InProgress'
}
function status(value: string) {
  return value === 'InProgress' ? 'In Progress' : value
}

function VisitInfo({ visit, project }: { visit: SurveyVisit; project?: SurveyProjectOption }) {
  const address = [project?.mallAddress, project?.mallCity].filter(Boolean).join(', ')
  const contact = [project?.mallContactName, project?.mallContactPosition].filter(Boolean).join(' · ')
  const fields = [
    ['Planned Date', visit.plannedDate],
    ['Actual Visit Date', visit.actualVisitDate],
    ['Survey Personnel', visit.personnel.map(person => [person.name, person.phone].filter(Boolean).join(' — ')).join('\n')],
    ['Mall Address', address],
    ['Mall Contact', [contact, project?.mallContactPhone, project?.mallContactEmail].filter(Boolean).join('\n')],
  ]
  return <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-body-md">
    {fields.map(([label, value]) => <div key={label} className={label === 'Mall Contact' ? 'sm:col-span-2' : ''}>
      <dt className={small}>{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap break-words">{value || '—'}</dd>
    </div>)}
  </dl>
}

const visitActions = ['Start', 'Edit', 'Cancel', 'Confirm'] as const
type VisitAction = typeof visitActions[number]

function VisitActions({ visit, sequence, disabled, waiting, canConfirm, onProceed }: {
  visit: SurveyVisit; sequence: number; disabled: boolean; waiting: boolean; canConfirm: boolean
  onProceed: (action: VisitAction, withResults: boolean) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [action, setAction] = useState<VisitAction | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const blocked = {
    Start: visit.status !== 'Planned' || waiting,
    Edit: false,
    Cancel: false,
    Confirm: !canConfirm || waiting,
  }

  useEffect(() => {
    if (!action) return
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [action])

  function proceed(withResults = false) {
    if (!action || disabled || blocked[action]) return
    setAction(null)
    onProceed(action, withResults)
  }

  return <>
    <div className="flex items-center w-fit max-w-full"
      onPointerEnter={event => { if (event.pointerType === 'mouse') setExpanded(true) }}
      onPointerLeave={event => {
        if (event.pointerType === 'mouse' && !event.currentTarget.querySelector(':focus-visible')) setExpanded(false)
      }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false) }}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          trigger.current?.focus()
          setExpanded(false)
        }
      }}>
      <button ref={trigger} className={button + ' flex items-center gap-1.5 shrink-0'}
        aria-expanded={expanded} aria-controls="visit-actions" onClick={() => setExpanded(open => !open)}>
        Actions <span aria-hidden="true" className="material-symbols-outlined">{expanded ? 'chevron_left' : 'chevron_right'}</span>
      </button>
      <div id="visit-actions" role="group" aria-label="Visit actions" aria-hidden={!expanded} inert={!expanded}
        className={'grid min-w-0 motion-safe:transition-[grid-template-columns,opacity] duration-200 ' +
          (expanded ? 'grid-cols-[1fr] opacity-100' : 'grid-cols-[0fr] opacity-0')}>
        <div className="min-w-0 overflow-hidden">
          <div className="flex items-center gap-1.5 pl-2 overflow-x-auto">
            {visitActions.map(name => <button key={name} disabled={disabled || blocked[name]}
              className={'shrink-0 rounded-xl px-2 py-1.5 border border-outline-variant text-label-lg font-label-lg enabled:hover:bg-surface-container-high disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed ' +
                (name === 'Start' ? 'enabled:bg-primary enabled:hover:bg-[#dc2626] enabled:hover:text-white' : '')}
              onClick={() => { trigger.current?.focus(); setAction(name) }}>{name} Visit</button>)}
          </div>
        </div>
      </div>
    </div>
    {action && <dialog ref={dialog} aria-labelledby="visit-action-title" onCancel={() => setAction(null)}
      className="m-auto w-[min(460px,94vw)] max-w-none rounded-2xl bg-surface-container-lowest text-on-surface shadow-xl backdrop:bg-black/35 p-6 space-y-4">
      <h3 id="visit-action-title" className="text-title-lg font-title-lg">{action} Visit {sequence}?</h3>
      <p className={small}>{visitTypeLabel(visit.surveyType)} · {visit.plannedDate}</p>
      {action === 'Cancel' && <p className={small}>This visit will be cancelled and can no longer be edited.</p>}
      {action === 'Confirm' && <>
        {!visit.actualVisitDate && <p className={small}>Use Edit Visit to enter an actual date before confirming with results.</p>}
        {!visit.notes?.trim() && <p className={small}>Save the reason in Notes to confirm without results.</p>}
      </>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button className={button} onClick={() => setAction(null)}>Back</button>
        {action === 'Confirm' ? <>
          <button className={button} disabled={!visit.notes?.trim()} onClick={() => proceed(false)}>Confirm without results</button>
          <button className={primary} disabled={!visit.actualVisitDate} onClick={() => proceed(true)}>Confirm with results</button>
        </> : <button className={primary} onClick={() => proceed()}>Confirm</button>}
      </div>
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
    <p role="alert">{error || (id ? 'This work order is unavailable.' : 'Select a survey work order to preview.')}</p>
    {error && <button className={button} onClick={() => setRetry(retry + 1)}>Retry</button>}
  </section>
  return <OrderDetail key={record.workOrder.id} workspace={workspace} initial={record} edit={params.get('edit') === '1'} />
}

function OrderDetail({ workspace, initial, edit }: {
  workspace: SurveyWorkspace; initial: SurveyWorkspaceRecord; edit: boolean
}) {
  const { user } = useIdentity()
  const [record, setRecord] = useState(initial)
  const order = record.workOrder
  const project = workspace.projects.find(item => item.id === record.projectId)
  const canConfirm = workspace.canOverrideResponsibleDesigner ||
    (user?.jobPositionCode === 'DESIGNER' && user.id === project?.responsibleDesignerId)
  const currentVisit = order.visits.find(unfinished)
  const [selection, setSelection] = useState(currentVisit?.id ?? order.visits.at(-1)?.id)
  const visit = order.visits.find(item => item.id === selection) ?? order.visits.at(-1)
  const sequence = visit ? order.visits.indexOf(visit) + 1 : 0
  const active = ['Planned', 'InProgress'].includes(order.status)
  const paused = order.status === 'Paused'
  const canEditVisit = active && visit && unfinished(visit)
  const waiting = canEditVisit && visit.id !== currentVisit?.id
  const [editor, setEditor] = useState<'add' | 'order' | 'visit' | null>(
    edit && order.status === 'Planned' ? 'order' : edit && canEditVisit ? 'visit' : null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [category, setCategory] = useState('SurveyRequirement')
  const [draftNotes, setDraftNotes] = useState<string | null>(null)
  const notes = draftNotes ?? visit?.notes ?? ''
  const notesChanged = notes !== (visit?.notes ?? '')
  const number = surveyNumber(order.surveyNumber)
  const { Overview: projectUrl, Surveys } = projectLinks(record.projectId, order.id)
  const orderPath = '/surveys/work-orders/' + order.id
  const visitPath = orderPath + '/visits/' + visit?.id
  const latestType = order.visits.at(-1)?.surveyType ?? order.surveyType

  const changesPending = busy || notesChanged

  function saved(updated: SurveyWorkspaceRecord) {
    if (editor === 'add') setSelection(updated.workOrder.visits.at(-1)?.id)
    if (editor === 'visit' || editor === 'add') setDraftNotes(null)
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

  function saveNotes(item: SurveyVisit) {
    void run(async () => {
      const result = await updateSurveyVisit(order.id, item.id, {
        plannedDate: item.plannedDate, actualVisitDate: item.actualVisitDate,
        personnel: item.personnel, findings: item.findings, notes: notes.trim() || null,
      })
      setDraftNotes(null)
      return result
    })
  }

  function transition(path: string, question?: string) {
    if (!question || window.confirm(question)) void run(() => transitionSurvey(path))
  }

  function fileLink(file: TimelineStoredFile) {
    return <button key={file.id} disabled={busy} className="hover:underline text-left break-all"
      onClick={() => void run(() => downloadSurveyFile(file.id, file.originalFileName))}>{file.originalFileName}</button>
  }

  function upload(title: string, path: string) {
    return <label className={button + ' cursor-pointer focus-within:ring-1'}>
      {title}<input className="sr-only" type="file" disabled={busy} onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) void run(() => uploadSurveyFile(path, file))
      }} />
    </label>
  }

  return <>
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <nav aria-label="Breadcrumb" className={'flex items-center gap-2 ' + small}>
          <a target="_top" href="/projects">Projects</a> / <a target="_top" href={projectUrl}>{record.projectNumber}</a> /
          <a target="_top" href={Surveys}>Surveys</a> / <span className="text-on-surface font-medium">{number}</span>
        </nav>
      </div>
      <div className={card + ' p-6'}>
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className={badge}>{record.projectNumber}</span>
              <span className={blue}>Type: {visitTypeLabel(latestType)}</span>
              <span className={small}>{record.brandNameSnapshot} · {record.mallNameSnapshot}</span>
            </div>
            <h2 className="text-headline-md font-headline-md text-on-surface">Survey Work Order: {number}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {order.status === 'Planned' && <button className={button} disabled={busy} onClick={() => setEditor('order')}>Edit Work Order</button>}
            <div className="flex flex-col items-end gap-1.5">
              <span className="text-label-sm text-on-surface-variant uppercase">Work Order Status</span>
              <span className={badge}><span className="w-2 h-2 rounded-full bg-primary mr-2" />{status(order.status)}</span>
            </div>
          </div>
        </div>
        <div className={'mt-5 pt-4 border-t border-outline-variant flex flex-wrap items-center gap-x-8 gap-y-2 ' + small}>
          <span>Created: <strong>{order.createdAt.slice(0, 10)}</strong>{order.createdByName && ' · ' + order.createdByName}</span>
          <span>Current Responsible Designer: <strong>{project?.responsibleDesignerName || 'Unassigned'}</strong></span>
        </div>
        {order.notes && <p className="mt-3 text-body-sm whitespace-pre-wrap break-words"><strong>Survey Requirements · </strong>{order.notes}</p>}
      </div>
      <ProjectTabs projectId={record.projectId} active="Surveys" workOrderId={order.id} />
    </section>
    {error && <p role="alert" className="sticky top-2 z-10 rounded-xl bg-error-container text-on-error-container p-3">{error}</p>}
    <section className={card + ' p-5 space-y-4'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="text-title-lg font-title-lg">Work Order Completion &amp; Report</h3>
          <span className={badge}>Visits: {order.visits.filter(item => !unfinished(item)).length} / {order.visits.length} closed</span>
          <span className={badge}>Report: {order.finalSurveyReportFile ? 'Uploaded' : 'Missing'}</span>
        </div>
        {(active || paused) && <div className="flex flex-wrap items-center gap-2.5">
          <button className={primary} disabled={changesPending || !active || !canConfirm || !order.finalSurveyReportFile || !!currentVisit || !order.visits.length}
            onClick={() => transition(orderPath + '/complete', 'Complete this work order? No further visits can be added.')}>Complete Work Order</button>
          <button className={button} disabled={changesPending} onClick={() => transition(orderPath + (paused ? '/resume' : '/pause'))}>
            {paused ? 'Resume' : 'Pause'} Work Order</button>
          <button className={button} disabled={changesPending} onClick={() => transition(orderPath + '/cancel', 'Cancel this work order and its unfinished visits?')}>Cancel Work Order</button>
        </div>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-outline-variant">
        <div className="flex flex-wrap items-center gap-3">
          {order.finalSurveyReportFile && <span className={badge}>{fileLink(order.finalSurveyReportFile)}</span>}
          {active && canConfirm && upload('Upload / Replace Report', orderPath + '/final-report')}
        </div>
        <p className={small}>{active && !canConfirm ? 'The assigned designer confirms visits, uploads the final report and completes this work order.' :
          paused ? 'Resume the work order to continue.' : active ? 'Close all visits and upload the final report before completing the work order.' : ''}</p>
      </div>
    </section>
    <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <div className={card + ' xl:col-span-5 p-6 space-y-5'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-title-lg font-title-lg">Visit Sequence</h3>
          <button className="px-3 py-1.5 rounded-xl border border-outline-variant text-label-lg font-label-lg transition-colors duration-150 enabled:hover:bg-[#dc2626] enabled:hover:border-[#dc2626] enabled:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={changesPending || !active} onClick={() => setEditor('add')}>+ Create Visit</button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-label-sm text-on-surface-variant">
          Statuses: {['Planned', 'In Progress', 'Completed', 'Cancelled'].map(name => <span className={badge} key={name}>{name}</span>)}
        </div>
        {order.visits.map((item, index) => <button key={item.id} disabled={changesPending} aria-pressed={item.id === visit?.id}
          onClick={() => { setSelection(item.id); setDraftNotes(null); setError('') }}
          className={'block w-full text-left p-4 rounded-xl ' + (item.id === visit?.id
            ? 'border-2 border-[#18181b] bg-surface-container-low' : 'border border-outline-variant hover:bg-surface-container-low')}>
          <span className="flex flex-wrap justify-between items-center gap-2 mb-3">
            <span className="text-title-md font-title-md">Visit {index + 1} — {visitTypeLabel(item.surveyType)}</span>
            <span className={unfinished(item) ? blue : badge}>{status(item.status)}</span>
          </span>
          <span className={'grid grid-cols-2 gap-y-2 gap-x-4 ' + small}>
            <span>Planned: {item.plannedDate}</span><span>Actual: {item.actualVisitDate || '—'}</span>
            <span>Survey Personnel: {item.personnel.map(person => person.name).join(', ')}</span>
            <span>Report: {item.visitReportFile ? 'Ready' : 'Missing'}</span>
          </span>
        </button>)}
      </div>
      {visit && <div className={card + ' xl:col-span-7 p-6 space-y-6'}>
        <div className="space-y-4 pb-4 border-b border-outline-variant">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-title-lg font-title-lg">Visit {sequence} Detail — {status(visit.status)}</h3>
            <span className={blue}>{visitTypeLabel(visit.surveyType)}</span>
          </div>
          {canEditVisit && <VisitActions key={visit.id} visit={visit} sequence={sequence} disabled={changesPending}
            waiting={!!waiting} canConfirm={canConfirm} onProceed={(action, withResults) => {
              if (action === 'Edit') setEditor('visit')
              else if (action === 'Confirm') void run(() => confirmSurveyVisit(order.id, visit.id, {
                hasMeasurementResult: withResults, noResultReason: withResults ? null : notes.trim(),
              }))
              else transition(visitPath + (action === 'Start' ? '/start' : '/cancel'))
            }} />}
          {waiting && <p className={small}>Complete or cancel earlier visits before starting or confirming this visit.</p>}
        </div>
        <VisitInfo visit={visit} project={project} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2 space-y-2">
            <label className={'block ' + small}>Notes
              <textarea className="mt-1 block w-full p-3 rounded-lg bg-surface-container-low border border-outline-variant text-body-md text-on-surface"
                rows={3} readOnly={!canEditVisit || busy} value={notes} onChange={event => setDraftNotes(event.target.value)} />
            </label>
            {canEditVisit && notesChanged && <div className="flex justify-end gap-2">
              <button className={button} disabled={busy} onClick={() => setDraftNotes(null)}>Discard</button>
              <button className={primary} disabled={busy} onClick={() => saveNotes(visit)}>Save Notes</button>
            </div>}
          </div>
          <div className="md:col-span-2 flex items-center flex-wrap gap-3 text-body-sm">
            Visit Report {visit.visitReportFile ? fileLink(visit.visitReportFile) : '—'}
            {active && upload('Upload Visit Report', visitPath + '/report')}
          </div>
        </div>
        <div className="pt-4 border-t border-outline-variant space-y-4">
          <h4 className="text-title-md font-title-md">Source Files Grouped by Category</h4>
          {active && <div className="flex gap-2 items-center flex-wrap">
            <select aria-label="File category" value={category} onChange={event => setCategory(event.target.value)} className="rounded-xl text-body-sm border-outline-variant">
              {Object.entries(categories).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
            {upload('Upload File', visitPath + '/files/' + category)}
          </div>}
          {Object.entries(categories).map(([key, name]) => {
            const files = visit.files.filter(file => file.category === key)
            return files.length ? <div key={key} className="p-3.5 rounded-lg border border-outline-variant bg-surface-container-low space-y-2">
              <p className="text-label-md uppercase text-on-surface-variant">{name}</p>
              {files.map(item => <div key={item.file.id} className="text-body-sm">{fileLink(item.file)}</div>)}
            </div> : null
          })}
        </div>
      </div>}
    </section>
    {editor && <SurveyEditor workspace={workspace} target={editor === 'visit' && visit
      ? { mode: 'visit', record, visit } : { mode: editor === 'add' ? 'add' : 'order', record }}
      onClose={() => setEditor(null)} onSaved={saved} />}
  </>
}
