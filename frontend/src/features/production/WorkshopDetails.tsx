import { useState } from 'react'
import FileName from '../../components/FileName'
import { postRecord, uploadWorkshopPhoto } from '../../lib/api'
import { formatDate, formatDateTime } from '../../lib/format'
import type { ProductionOrderRecord, WorkshopPhoto, WorkshopProgressRecord } from '../../types'
import { label, useSave } from '../workflow/shared'

function localDateTime(value: string) {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function workshopPhotoPath(orderId: string, progressId: string) {
  return `/api/production/orders/${encodeURIComponent(orderId)}/workshops/${encodeURIComponent(progressId)}/photos`
}

export default function WorkshopDetails({ progress, order, canEdit, refreshing, refresh }: {
  progress: WorkshopProgressRecord
  order: ProductionOrderRecord
  canEdit: boolean
  refreshing: boolean
  refresh: () => void
}) {
  const [editing, setEditing] = useState(false)
  const { busy, save, message } = useSave()
  const pending = busy || refreshing
  const editSchedule = canEdit && progress.status !== 'Completed'
  const hasStarted = ['InProgress', 'Blocked', 'Completed'].includes(progress.status)
  const canUpload = canEdit && hasStarted && order.status === 'InProduction'
  const actualStart = progress.actualStartedAt ?? progress.history?.find(change =>
    change.previousStatus === 'NotStarted' && change.newStatus === 'InProgress')?.changedAt
  const lastChange = progress.history?.[0]
  const completedAt = progress.status === 'Completed'
    ? progress.history?.find(change => change.newStatus === 'Completed')?.changedAt : undefined
  const photos = progress.photos ?? []
  const overdue = progress.expectedCompletionDate && progress.status !== 'Completed' &&
    order.status !== 'Cancelled' && progress.status !== 'NotApplicable' &&
    progress.expectedCompletionDate < localDateTime(new Date().toISOString()).slice(0, 10)
  const updatePath = `/projects/${encodeURIComponent(order.projectId)}/production/${encodeURIComponent(order.id)}`

  return <div className="workshop-detail">
    {message}
    <section className="workshop-detail-section" aria-label="Workshop Schedule">
      <div className="workshop-detail-heading">
        <h3>Schedule</h3>
        {editSchedule && !editing && <button type="button" className="button button-secondary button-small"
          disabled={pending} onClick={() => setEditing(true)}>Edit Schedule</button>}
      </div>
      {editing && editSchedule ? <form className="workshop-schedule-form" onSubmit={event => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        const enteredStart = String(form.get('startedAt') ?? '')
        void save(async () => {
          await postRecord(updatePath, {
            action: 'schedule-workshop',
            progressId: progress.progressId,
            updatedAt: order.updatedAt,
            expectedCompletionDate: form.get('expectedCompletionDate') || null,
            actualStartedAt: enteredStart && enteredStart !== (actualStart ? localDateTime(actualStart) : '')
              ? new Date(enteredStart).toISOString() : null,
          })
          setEditing(false)
          refresh()
        })
      }}>
        {hasStarted && <label className="field"><span>Actual Start</span>
          <input name="startedAt" type="datetime-local" defaultValue={actualStart ? localDateTime(actualStart) : ''}
            max={localDateTime(new Date().toISOString())} required={Boolean(actualStart)} disabled={pending} />
        </label>}
        <label className="field"><span>Expected Completion</span>
          <input name="expectedCompletionDate" type="date" defaultValue={progress.expectedCompletionDate ?? ''} disabled={pending} />
        </label>
        <div className="workshop-actions">
          <button type="button" className="button button-secondary button-small" disabled={pending} onClick={() => setEditing(false)}>Cancel</button>
          <button type="submit" className="button button-primary button-small" disabled={pending}>{busy ? 'Saving…' : 'Save Schedule'}</button>
        </div>
      </form> : <dl className="workshop-schedule">
        <div><dt>Actual Start</dt><dd><small>{formatDateTime(actualStart)}</small></dd></div>
        <div><dt>Expected Completion</dt><dd><small>{formatDate(progress.expectedCompletionDate)}</small>
          {overdue && <span className="workflow-badge workflow-badge--error">Overdue</span>}</dd></div>
        {completedAt && <div><dt>Actual Completion</dt><dd><small>{formatDateTime(completedAt)}</small></dd></div>}
        {lastChange && <div><dt>Last Progress Update</dt>
          <dd><span><small>{formatDateTime(lastChange.changedAt)}</small> · {lastChange.changedBy}</span></dd></div>}
      </dl>}
      {progress.notes && <p className="workshop-detail-note"><strong>Progress Note</strong> {progress.notes}</p>}
    </section>
    <section className="workshop-detail-section" aria-label="Progress Photos">
      <div className="workshop-detail-heading">
        <h3>Progress Photos{photos.length > 0 && ` (${photos.length})`}</h3>
        {canUpload && <label className="button button-secondary button-small file-picker-button">
          <span aria-hidden="true" className="material-symbols-outlined">upload</span>
          {busy ? 'Working…' : 'Upload Photo'}
          <input type="file" aria-label="Upload Progress Photo" accept=".jpg,.jpeg,.png,.gif,.webp" disabled={pending}
            onChange={event => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (file) void save(async () => {
                if (file.size > 10 * 1024 * 1024) throw new Error('Select a photo up to 10 MB.')
                await uploadWorkshopPhoto(`${updatePath}/workshops/${encodeURIComponent(progress.progressId)}/photos`, file, order.updatedAt)
                refresh()
              })
            }} />
        </label>}
      </div>
      {photos.length ? <WorkshopPhotoGallery photos={photos} photoPath={workshopPhotoPath(order.id, progress.progressId)} />
        : <p className="workshop-detail-note">No progress photos yet.</p>}
    </section>
    <WorkshopReworkHistory progress={progress} orderId={order.id} />
  </div>
}

function WorkshopPhotoGallery({ photos, photoPath }: { photos: WorkshopPhoto[]; photoPath: string }) {
  return <ul className="workshop-photo-grid">
    {photos.map(photo => {
      const url = `${photoPath}/${encodeURIComponent(photo.id)}`
      return <li key={photo.id}>
        <img src={url + '/preview'} alt="" loading="lazy" />
        <div className="workshop-photo-info">
          <FileName name={photo.fileName} contentType={photo.contentType} previewUrl={url + '/preview'} />
          <span className="workshop-photo-size">{Math.ceil(photo.fileSize / 1024)} KB</span>
          <a className="button button-small workshop-photo-download" href={url + '/download'}
            aria-label={`Download ${photo.fileName}`} title={`Download ${photo.fileName}`}>
            <span aria-hidden="true" className="material-symbols-outlined">download</span>
          </a>
        </div>
      </li>
    })}
  </ul>
}

function WorkshopReworkHistory({ progress, orderId }: { progress: WorkshopProgressRecord; orderId: string }) {
  if (!progress.reworkHistory?.length) return null

  return <section className="workshop-detail-section" aria-label={`${progress.workshopName} Rework History`}>
    <div className="workshop-detail-heading"><h3>Rework History</h3></div>
    {progress.reworkHistory.map(entry => <details key={entry.id} className="workshop-rework-entry">
      <summary>
        <strong>{label(entry.reason)}</strong>
        <span className="workshop-rework-meta">{entry.recordedByName} · {formatDateTime(entry.recordedAt)}</span>
      </summary>
      <div className="workshop-rework-content">
        {entry.note && <p className="workshop-detail-note">{entry.note}</p>}
        {entry.photos?.length ? <WorkshopPhotoGallery photos={entry.photos} photoPath={workshopPhotoPath(orderId, progress.progressId)} />
          : <p className="workshop-detail-note">No photos attached.</p>}
      </div>
    </details>)}
  </section>
}
