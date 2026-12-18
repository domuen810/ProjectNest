import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  createSurveyVisit, createSurveyWorkOrder, getErrorMessage,
  updateSurveyVisit, updateSurveyWorkOrder, uploadSurveyFile,
} from '../../lib/api'
import type { SurveyPersonnel, SurveyVisit, SurveyWorkspace, SurveyWorkspaceRecord } from '../../types'
import { surveyNumber, surveyPreviewUrl, visitTypeLabel, visitTypes } from './surveyTypes'

const field = 'mt-1 w-full rounded-xl border-outline-variant text-body-sm text-on-surface px-3 py-2 focus:border-on-surface focus:ring-0'
const secondary = 'rounded-xl border border-outline-variant px-4 py-2 text-label-lg font-label-lg hover:bg-surface-container'
const primary = 'rounded-xl bg-primary text-on-primary px-4 py-2 text-label-lg font-label-lg hover:bg-[#dc2626] hover:text-white disabled:opacity-50'
const group = 'space-y-4 border-t border-outline-variant pt-5'
const grid = 'grid grid-cols-1 sm:grid-cols-2 gap-4'
const emptyPerson = () => ({ name: '', phone: '' })

type Target =
  | { mode: 'create'; projectId: string }
  | { mode: 'add'; record: SurveyWorkspaceRecord }
  | { mode: 'order'; record: SurveyWorkspaceRecord }
  | { mode: 'visit'; record: SurveyWorkspaceRecord; visit: SurveyVisit }

type Props = {
  workspace: SurveyWorkspace
  target: Target
  onClose: () => void
  onSaved: (record: SurveyWorkspaceRecord) => void
}

function personnelOptions(workspace: SurveyWorkspace, current: SurveyWorkspaceRecord['workOrder'] | null) {
  const people = new Map<string, SurveyPersonnel>()
  const known = new Set<string>()
  for (const { workOrder } of workspace.workOrders) {
    const visits = current?.id === workOrder.id ? current.visits : workOrder.visits
    for (const visit of visits) {
      for (const person of visit.personnel) {
        people.set(JSON.stringify([person.name, person.phone]), person)
        known.add(person.name)
      }
    }
  }
  for (const name of workspace.personnelNames ?? []) {
    if (!known.has(name)) people.set(name, { name, phone: '' })
  }
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export default function SurveyEditor({ workspace, target, onClose, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const dirty = useRef(false)
  const order = target.mode === 'create' ? null : target.record.workOrder
  const visit = target.mode === 'visit' ? target.visit : null
  const [projectId, setProjectId] = useState(target.mode === 'create' ? target.projectId : target.record.projectId)
  const [query, setQuery] = useState('')
  const [notes, setNotes] = useState(order?.notes ?? '')
  const [type, setType] = useState(visit?.surveyType ?? '')
  const [planned, setPlanned] = useState(visit?.plannedDate ?? '')
  const [actual, setActual] = useState(visit?.actualVisitDate ?? '')
  const [visitNotes, setVisitNotes] = useState(visit?.notes ?? '')
  const [people, setPeople] = useState(visit?.personnel ?? [emptyPerson()])
  const choices = useMemo(() => personnelOptions(workspace, order), [workspace, order])
  const [files, setFiles] = useState<File[]>([])
  const [saved, setSaved] = useState<SurveyWorkspaceRecord | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const project = workspace.projects.find(item => item.id === projectId)
  const projects = workspace.projects.filter(item =>
    [item.projectNumber, item.brandNameSnapshot, item.mallNameSnapshot, item.shopNumber]
      .some(value => value?.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())))
  const blocked = target.mode === 'create' && project?.hasUnfinishedWorkOrder
  const existing = blocked && workspace.workOrders.find(item =>
    item.projectId === projectId && !['Completed', 'Cancelled'].includes(item.workOrder.status))
  const titles = { create: 'Create Survey Work Order', add: 'Create Visit', visit: 'Edit Visit', order: 'Edit Work Order' }

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  function close() {
    if (busy) return
    if (saved) {
      if (window.confirm('Your changes were saved. Continue without the remaining files?')) onSaved(saved)
    } else if (!dirty.current || window.confirm('Discard your unsaved changes?')) onClose()
  }

  function addFiles(items: FileList) {
    dirty.current = true
    const selection = Array.from(items)
    setFiles(current => [...current, ...selection].filter((file, index, all) =>
      index === all.findIndex(other => file.name === other.name && file.size === other.size && file.lastModified === other.lastModified)))
  }

  async function saveRecord() {
    if (target.mode === 'order') {
      return updateSurveyWorkOrder(target.record.workOrder.id, {
        plannedSurveyDate: target.record.workOrder.plannedSurveyDate, notes: notes.trim() || null,
      })
    }
    const personnel = people.map(person => ({ name: person.name.trim(), phone: person.phone.trim() }))
    if (!type || !planned || personnel.some(person => !person.name || !person.phone)) {
      throw new Error('Select a visit type and date and provide a name and phone number for each person.')
    }
    if (target.mode === 'create') {
      if (!project || blocked) throw new Error('Select a project without an unfinished work order.')
      return createSurveyWorkOrder({
        projectId, surveyType: type, plannedSurveyDate: null, notes: notes.trim() || null,
        firstVisitPlannedDate: planned, firstVisitPersonnel: personnel,
      })
    }
    if (target.mode === 'add') return createSurveyVisit(target.record.workOrder.id, type, planned, personnel)
    return updateSurveyVisit(target.record.workOrder.id, target.visit.id, {
      plannedDate: planned, actualVisitDate: actual || null, personnel,
      findings: target.visit.findings, notes: visitNotes.trim() || null,
    })
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || blocked) return
    setError('')
    setBusy(true)
    let result = saved
    try {
      if (files.some(file => !file.size || !/\.[^.]+$/.test(file.name))) {
        throw new Error('Remove empty files or files without an extension before saving.')
      }
      result ??= await saveRecord()
      const id = visit?.id ?? result.workOrder.visits.at(-1)?.id
      for (const file of files) {
        if (!id) throw new Error('The saved visit could not be located.')
        result = await uploadSurveyFile(`/surveys/work-orders/${result.workOrder.id}/visits/${id}/files/SurveyRequirement`, file)
        setFiles(remaining => remaining.slice(1))
      }
      onSaved(result)
    } catch (reason) {
      setSaved(result)
      setError((result ? 'Saved. Retry the remaining uploads. ' : '') + getErrorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="editor-title" onCancel={event => { event.preventDefault(); close() }}
      className="m-auto w-[min(760px,94vw)] max-w-none rounded-2xl bg-surface-container-lowest text-on-surface shadow-xl backdrop:bg-black/35">
      <form onSubmit={submit} onChange={() => { dirty.current = true }} className="flex flex-col max-h-[90vh] text-body-sm">
        <div className="flex items-center justify-between border-b border-outline-variant px-6 py-4">
          <h2 id="editor-title" className="text-title-lg font-title-lg">{titles[target.mode]}</h2>
          <button type="button" className="p-1 text-xl" aria-label="Close" disabled={busy} onClick={close}>×</button>
        </div>
        <div className="overflow-y-auto px-6 py-5 space-y-5">
          <fieldset disabled={busy || !!saved} className="space-y-5">
            {target.mode === 'create' ? <section className="space-y-3">
              <h3 className="text-title-md font-title-md">Project Information</h3>
              <div className={grid}>
                <label>Search projects<input type="search" className={field} placeholder="Project No., Brand, Mall or Store"
                  value={query} onChange={event => { setQuery(event.target.value); setProjectId('') }} /></label>
                <label>Project *<select required className={field} value={projectId} onChange={event => setProjectId(event.target.value)}>
                  <option value="">{projects.length ? 'Select project' : 'No matching projects'}</option>
                  {projects.map(item => <option key={item.id} value={item.id}>
                    {item.projectNumber} · {item.brandNameSnapshot} · {item.mallNameSnapshot}
                  </option>)}
                </select></label>
              </div>
              {project && <dl className="grid grid-cols-2 gap-3 rounded-xl bg-surface-container-low p-4">
                {Object.entries({
                  Brand: project.brandNameSnapshot, Mall: project.mallNameSnapshot,
                  Store: [project.floor, project.shopNumber].filter(Boolean).join(' · '),
                  'Responsible Designer': project.responsibleDesignerName, 'Opening Date': project.openingDate,
                  'Initial Area': project.initialArea == null ? '' : `${project.initialArea} m²`,
                  'Mall Address': [project.mallCity, project.mallAddress].filter(Boolean).join(', '),
                  'Mall Contact': [project.mallContactName, project.mallContactPhone].filter(Boolean).join(' · '),
                }).map(([key, value]) => <div key={key}><dt className="text-on-surface-variant text-label-sm">{key}</dt><dd>{value || '—'}</dd></div>)}
              </dl>}
              {blocked && <p role="alert" className="text-error">This project already has an unfinished survey work order.{' '}
                {existing && <a className="underline" target="_top" href={surveyPreviewUrl(existing.workOrder.id)}>Open work order</a>}</p>}
            </section> : <p>{target.record.projectNumber} · {surveyNumber(target.record.workOrder.surveyNumber)}</p>}
            {(target.mode === 'create' || target.mode === 'order') && <section className={group}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-title-md font-title-md">Work Order Information</h3>
                {!order && <span className="text-on-surface-variant">Survey No. · Auto-generated on save</span>}
              </div>
              <label className="block">Survey Requirements<textarea rows={2} className={field} value={notes} onChange={event => setNotes(event.target.value)} /></label>
            </section>}
            {target.mode !== 'order' && <section className={group}>
              <h3 className="text-title-md font-title-md">Visit {visit && order ? order.visits.findIndex(item => item.id === visit.id) + 1 : (order?.visits.length ?? 0) + 1}</h3>
              <div className={grid}>
                {visit ? <div>Visit Type<p className="mt-3">{visitTypeLabel(type)}</p></div> :
                  <label>Visit Type *<select required className={field} value={type} onChange={event => setType(event.target.value)}>
                    <option value="">Select visit type</option>
                    {Object.entries(visitTypes).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                  </select></label>}
                <label>Planned Date *<input type="date" required className={field} value={planned}
                  readOnly={!!visit && visit.status !== 'Planned'} onChange={event => setPlanned(event.target.value)} /></label>
              </div>
              <div className="space-y-2">
                <label className="block">Survey Personnel *
                  <select value="" className={field} onChange={event => {
                    const person = choices[Number(event.target.value)]
                    if (!person) return
                    setPeople(current => [...current.filter(item => item.name || item.phone), person])
                  }}>
                    <option value="" disabled>Select personnel or enter a name and phone below</option>
                    {choices.map((item, index) => <option key={index} value={index}
                      disabled={people.some(person => person.name === item.name && person.phone === item.phone)}>
                      {item.name}{item.phone && ' · ' + item.phone}</option>)}
                  </select>
                </label>
                {people.map((person, index) => <div key={index} className="flex gap-2 items-center">
                  {(['name', 'phone'] as const).map(key => <input key={key} type={key === 'phone' ? 'tel' : 'text'} required
                    aria-label={`Person ${index + 1} ${key}`} placeholder={key === 'name' ? 'Name' : 'Phone'} value={person[key]} className={field + ' min-w-0'}
                    onChange={event => setPeople(people.map((item, i) => i === index ? { ...item, [key]: event.target.value } : item))} />)}
                  <button type="button" className="px-2 text-lg" aria-label={`Remove person ${index + 1}`}
                    onClick={() => setPeople(people.length === 1 ? [emptyPerson()] : people.filter((_, i) => i !== index))}>×</button>
                </div>)}
                <button type="button" className="font-label-lg hover:underline" onClick={() => setPeople([...people, emptyPerson()])}>+ Add Personnel</button>
              </div>
              {visit && <div className="space-y-3">
                <label className="block">Actual Visit Date<input type="date" className={field} value={actual} required={!!visit.actualVisitDate} onChange={event => setActual(event.target.value)} /></label>
                <label className="block">Notes<textarea rows={2} className={field} value={visitNotes} onChange={event => setVisitNotes(event.target.value)} /></label>
              </div>}
            </section>}
          </fieldset>
          {target.mode !== 'order' && <div className="space-y-2">
            <p>Survey Requirement Files</p>
            <label className="block rounded-xl border border-dashed border-outline-variant p-4 text-center cursor-pointer hover:bg-surface-container-low focus-within:ring-1"
              onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (!busy) addFiles(event.dataTransfer.files) }}>
              <input type="file" multiple disabled={busy} className="sr-only" onChange={event => {
                if (event.target.files) addFiles(event.target.files)
                event.target.value = ''
              }} />Upload files or drag and drop
            </label>
            {files.map((file, index) => <div key={index} className="flex items-center justify-between gap-3 break-all">
              {file.name}<button type="button" disabled={busy} onClick={() => setFiles(files.filter(item => item !== file))}>Remove</button>
            </div>)}
          </div>}
        </div>
        <div className="px-6 py-4 border-t border-outline-variant space-y-3">
          {error && <p role="alert" className="text-error">{error}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" className={secondary} disabled={busy} onClick={close}>{saved ? 'Continue without files' : 'Cancel'}</button>
            <button type="submit" className={primary} disabled={busy || blocked}>
              {busy ? 'Saving…' : saved ? (files.length ? 'Retry upload' : 'Continue') : target.mode === 'create' ? 'Create Work Order' : target.mode === 'add' ? 'Create Visit' : 'Save'}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  )
}
