import { useState } from 'react'
import { formatDate, formatDateTime } from '../../lib/format'
import { downloadSurveyFile, getErrorMessage } from '../../lib/api'
import type {
  DrawingRevision,
  Project,
  ProjectLifecycleTimeline as ProjectLifecycleTimelineData,
  ProductionOrder,
  SurveyWorkOrder,
  TimelineStageStatus,
  TimelineStoredFile,
} from '../../types'

const drawingStages = [
  { value: 'InitialDesign', label: 'Initial / Concept Design' },
  { value: 'MallSigned', label: 'Mall Submission & Sign-off' },
  { value: 'Construction', label: 'Construction Drawings' },
  { value: 'ProductionOrder', label: 'Production Drawings & Release' },
] as const

const statusLabels: Record<TimelineStageStatus, string> = {
  NotStarted: 'Not Started',
  InProgress: 'In Progress',
  Completed: 'Completed',
  Blocked: 'Blocked',
  Planned: 'Planned',
}

function displayValue(value: string) {
  return value.replace(/([a-z])([A-Z])/g, '$1 $2')
}

function latestDate(values: (string | null | undefined)[]) {
  return values
    .filter((value): value is string => Boolean(value))
    .sort((left, right) => right.localeCompare(left))[0]
}

function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="detail-item">
      <dt>{label}</dt>
      <dd>{value || '—'}</dd>
    </div>
  )
}

function FileMetadata({
  file,
  category,
  downloadable = false,
}: {
  file: TimelineStoredFile
  category?: string
  downloadable?: boolean
}) {
  const [downloadError, setDownloadError] = useState<string | null>(null)

  return (
    <li className="timeline-file">
      {category && <span className="timeline-file-category">{category}</span>}
      <strong>{file.originalFileName}</strong>
      <span>{file.contentType} · {Math.ceil(file.fileSize / 1024)} KB</span>
      <time dateTime={file.uploadedAt}>Uploaded {formatDateTime(file.uploadedAt)}</time>
      {downloadable && (
        <>
          <button
            className="button button-secondary button-small"
            onClick={() => {
              setDownloadError(null)
              void downloadSurveyFile(file.id, file.originalFileName).catch((error: unknown) =>
                setDownloadError(getErrorMessage(error)),
              )
            }}
            type="button"
          >
            Download
          </button>
          {downloadError && <span className="inline-error" role="alert">{downloadError}</span>}
        </>
      )}
    </li>
  )
}

function SurveyDetails({ workOrders }: { workOrders: SurveyWorkOrder[] }) {
  if (workOrders.length === 0) {
    return <p className="timeline-empty">No survey work orders are recorded for this project.</p>
  }

  const hasFiles = workOrders.some(
    (workOrder) =>
      workOrder.finalSurveyReportFile ||
      workOrder.visits.some(
        (visit) => visit.visitReportFile || visit.files.length > 0,
      ),
  )

  return (
    <div className="timeline-record-list">
      {workOrders.map((workOrder) => (
        <article className="timeline-record" key={workOrder.id}>
          <div className="timeline-record-heading">
            <div>
              <h3>Survey · #{String(workOrder.surveyNumber).padStart(3, '0')}</h3>
              <p>Created {formatDateTime(workOrder.createdAt)}</p>
            </div>
            <span className="timeline-record-status">{displayValue(workOrder.status)}</span>
          </div>
          <dl className="detail-list timeline-detail-list">
            <Detail label="Planned survey date" value={formatDate(workOrder.plannedSurveyDate)} />
            <Detail label="Created by" value={workOrder.createdByName} />
            <Detail label="Notes" value={workOrder.notes} />
          </dl>
          {workOrder.finalSurveyReportFile && (
            <div className="timeline-file-group">
              <h4>Final survey report</h4>
              <ul className="timeline-file-list">
                <FileMetadata downloadable file={workOrder.finalSurveyReportFile} />
              </ul>
            </div>
          )}
          {workOrder.visits.length > 0 && (
            <div className="timeline-nested-records">
              {workOrder.visits.map((visit) => (
                <section className="timeline-nested-record" key={visit.id}>
                  <div className="timeline-record-heading">
                    <div>
                      <h4>{displayValue(visit.surveyType)} visit</h4>
                      <p>
                        {visit.actualVisitDate
                          ? `Visited ${formatDate(visit.actualVisitDate)}`
                          : `Planned ${formatDate(visit.plannedDate)}`}
                      </p>
                    </div>
                    <span className="timeline-record-status">{displayValue(visit.status)}</span>
                  </div>
                  {(visit.findings || visit.noResultReason || visit.notes || visit.confirmedByDesignerName) && (
                    <dl className="detail-list timeline-detail-list">
                      <Detail label="Findings" value={visit.findings} />
                      <Detail label="No-result reason" value={visit.noResultReason} />
                      <Detail label="Visit notes" value={visit.notes} />
                      <Detail label="Confirmed by" value={visit.confirmedByDesignerName} />
                      <Detail label="Confirmed at" value={formatDateTime(visit.confirmedAt)} />
                    </dl>
                  )}
                  {visit.personnel.length > 0 && (
                    <div className="timeline-file-group">
                      <h4>Survey personnel</h4>
                      <ul className="timeline-person-list">
                        {visit.personnel.map((person, index) => (
                          <li key={`${person.name}-${person.phone}-${index}`}>
                            <strong>{person.name}</strong><span>{person.phone}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {(visit.files.length > 0 || visit.visitReportFile) && (
                    <div className="timeline-file-group">
                      <h4>Visit documents</h4>
                      <ul className="timeline-file-list">
                        {visit.files.map(({ category, file }) => (
                          <FileMetadata
                            category={displayValue(category)}
                            downloadable
                            file={file}
                            key={file.id}
                          />
                        ))}
                        {visit.visitReportFile && (
                          <FileMetadata downloadable file={visit.visitReportFile} />
                        )}
                      </ul>
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}
        </article>
      ))}
      {hasFiles && <p className="inline-note">Survey source files and reports can be downloaded here.</p>}
    </div>
  )
}

function DrawingDetails({ revisions }: { revisions: DrawingRevision[] }) {
  if (revisions.length === 0) {
    return <p className="timeline-empty">No drawing revisions are recorded for this project.</p>
  }

  return (
    <>
      <div className="timeline-substages">
        {drawingStages.map((stage) => {
          const stageRevisions = revisions.filter((revision) => revision.stage === stage.value)
          return (
            <div className="timeline-substage" key={stage.value}>
              <span className={`timeline-substage-mark${stageRevisions.length ? ' is-complete' : ''}`} aria-hidden="true" />
              <strong>{stage.label}</strong>
              <span className="timeline-record-status">
                {stageRevisions.length ? 'Completed' : 'Not Started'}
              </span>
            </div>
          )
        })}
      </div>
      <div className="timeline-record-list">
        {revisions.map((revision) => (
          <DrawingRevisionRecord key={revision.id} revision={revision} />
        ))}
      </div>
      <p className="inline-note">
        Drawing file uploads and downloads are not available in the current API.
      </p>
    </>
  )
}

function DrawingRevisionRecord({ revision }: { revision: DrawingRevision }) {
  const stageLabel =
    drawingStages.find((stage) => stage.value === revision.stage)?.label ??
    displayValue(revision.stage)

  return (
    <article className="timeline-record">
      <div className="timeline-record-heading">
        <div>
          <h3>{stageLabel} · {revision.revisionNumber}</h3>
          <p>Recorded {formatDateTime(revision.createdAt)}</p>
        </div>
        <span className="timeline-record-status">
          {revision.isCurrent ? 'Current' : 'Previous revision'}
        </span>
      </div>
      <dl className="detail-list timeline-detail-list">
        <Detail label="Change scope" value={displayValue(revision.changeScope)} />
        <Detail label="Change reason" value={displayValue(revision.changeReason)} />
        <Detail label="Summary" value={revision.changeSummary} />
        <Detail label="Request / feedback" value={revision.feedbackOrChangeRequest} />
        <Detail label="Affected pages / areas" value={revision.affectedPagesOrAreas} />
      </dl>
      <div className="timeline-file-group">
        <h4>Associated files</h4>
        <ul className="timeline-file-list">
          {revision.files.map(({ fileRole, file }) => (
            <FileMetadata
              category={displayValue(fileRole)}
              file={file}
              key={file.id}
            />
          ))}
        </ul>
      </div>
    </article>
  )
}

function ProductionDetails({ orders }: { orders: ProductionOrder[] }) {
  if (orders.length === 0) {
    return <p className="timeline-empty">No production orders are recorded for this project.</p>
  }

  return (
    <div className="timeline-record-list">
      {orders.map((order) => (
        <article className="timeline-record" key={order.id}>
          <div className="timeline-record-heading">
            <div>
              <h3>Order {order.orderNumber}</h3>
              <p>Updated {formatDateTime(order.updatedAt)}</p>
            </div>
            <span className="timeline-record-status">{displayValue(order.status)}</span>
          </div>
          <dl className="detail-list timeline-detail-list">
            <Detail label="Scope" value={order.scope} />
            <Detail label="Current production drawing" value={order.currentDrawingRevisionNumber} />
          </dl>
          {order.workshopProgress.length > 0 ? (
            <div className="timeline-file-group">
              <h4>Recorded workshop progress</h4>
              <ul className="timeline-workshop-list">
                {order.workshopProgress.map((progress) => (
                  <li key={progress.workshopName}>
                    <strong>{progress.workshopName}</strong>
                    <span className="timeline-record-status">{displayValue(progress.status)}</span>
                    <span>
                      {progress.lastChangedAt
                        ? `Updated ${formatDateTime(progress.lastChangedAt)}`
                        : 'No status change recorded'}
                    </span>
                    {progress.lastChangedByName && <span>by {progress.lastChangedByName}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="timeline-empty">
              No workshop progress records are attached to this order.
            </p>
          )}
        </article>
      ))}
    </div>
  )
}

function PlannedStageDetails({ description }: { description: string }) {
  return (
    <div className="timeline-planned-details">
      <span className="timeline-unavailable-label">Not available in MVP</span>
      <p>{description}</p>
    </div>
  )
}

export default function ProjectLifecycleTimeline({
  project,
  timeline,
}: {
  project: Project
  timeline: ProjectLifecycleTimelineData
}) {
  const [expandedStage, setExpandedStage] = useState<string | null>(null)
  const actualSurveyDate = latestDate(
    timeline.surveyWorkOrders.flatMap((workOrder) =>
      workOrder.visits.map((visit) => visit.actualVisitDate),
    ),
  )
  const surveyDate = actualSurveyDate ?? latestDate(
    timeline.surveyWorkOrders.flatMap((workOrder) => [
      ...workOrder.visits.map((visit) => visit.plannedDate),
      workOrder.plannedSurveyDate,
    ]),
  )
  const designDate = latestDate(timeline.drawingRevisions.map((revision) => revision.createdAt))
  const productionDate = latestDate(timeline.productionOrders.map((order) => order.updatedAt))
  const stages = [
    {
      id: 'initiation',
      name: 'Project Initiation',
      status: 'Completed' as const,
      date: timeline.projectCreatedAt,
      dateLabel: 'Created',
      details: (
        <dl className="detail-list timeline-detail-list">
          <Detail label="Project number" value={project.projectNumber} />
          <Detail label="Brand" value={project.brandNameSnapshot} />
          <Detail label="Mall" value={project.mallNameSnapshot} />
          <Detail label="Location" value={[project.floor, project.shopNumber].filter(Boolean).join(' · ')} />
          <Detail label="Area" value={project.measuredArea?.toString() ?? project.initialArea?.toString()} />
          <Detail label="Expected opening" value={formatDate(project.openingDate)} />
          <Detail label="Responsible Designer" value={timeline.responsibleDesignerName ?? project.responsibleDesignerId ?? 'Not assigned'} />
          <Detail label="Project status" value={['Active', 'Paused', 'Cancelled', 'Completed'][project.status] ?? 'Unknown'} />
        </dl>
      ),
    },
    {
      id: 'survey',
      name: 'Site Survey',
      status: timeline.surveyStatus,
      date: surveyDate,
      dateLabel: actualSurveyDate ? 'Visited' : 'Planned',
      details: <SurveyDetails workOrders={timeline.surveyWorkOrders} />,
    },
    {
      id: 'design',
      name: 'Design',
      status: timeline.designStatus,
      date: designDate,
      dateLabel: 'Latest revision',
      details: <DrawingDetails revisions={timeline.drawingRevisions} />,
    },
    {
      id: 'production',
      name: 'Factory Production',
      status: timeline.productionStatus,
      date: productionDate,
      dateLabel: 'Latest update',
      details: <ProductionDetails orders={timeline.productionOrders} />,
    },
    {
      id: 'first-inspection',
      name: 'First Inspection',
      status: 'Planned' as const,
      date: null,
      dateLabel: '',
      details: (
        <PlannedStageDetails description="This inspection follows factory pre-assembly. Packing and dispatch can proceed only after it passes; inspection records and outcomes are not available in the MVP." />
      ),
    },
    {
      id: 'packing-dispatch',
      name: 'Packing & Dispatch',
      status: 'Planned' as const,
      date: null,
      dateLabel: '',
      details: (
        <PlannedStageDetails description="Dispatch and logistics workflows are not available in the MVP. Actual Packing & Shipping workshop progress, when recorded, is shown under Factory Production." />
      ),
    },
    {
      id: 'site-installation',
      name: 'Site Construction / Installation',
      status: 'Planned' as const,
      date: null,
      dateLabel: '',
      details: (
        <PlannedStageDetails description="Site construction and installation workflows are not available in the MVP." />
      ),
    },
    {
      id: 'second-inspection',
      name: 'Second Inspection',
      status: 'Planned' as const,
      date: null,
      dateLabel: '',
      details: (
        <PlannedStageDetails description="The final inspection involving the Mall, Client and Company follows installation. Any required rectification must be completed before Store Opening. Inspection records and rectification workflows are not available in the MVP." />
      ),
    },
    {
      id: 'store-opening',
      name: 'Store Opening',
      status: 'Planned' as const,
      date: project.openingDate,
      dateLabel: 'Expected opening',
      details: (
        <PlannedStageDetails description="Store-opening completion is not tracked in the MVP. The expected date below comes from the Project record." />
      ),
    },
  ]

  return (
    <section className="panel lifecycle-panel" aria-labelledby="project-lifecycle-title">
      <div className="panel-heading lifecycle-heading">
        <div>
          <p className="eyebrow">Project progress</p>
          <h2 id="project-lifecycle-title">Project Lifecycle Timeline</h2>
        </div>
        <p className="lifecycle-hint">Select a stage to view its records and details.</p>
      </div>
      <ol className="lifecycle-list">
        {stages.map((stage, index) => {
          const isExpanded = expandedStage === stage.id
          const isPlanned = stage.status === 'Planned'
          const triggerId = `lifecycle-trigger-${stage.id}`
          const panelId = `lifecycle-panel-${stage.id}`

          return (
            <li
              className={`lifecycle-item lifecycle-item--${stage.status.toLowerCase()}${isPlanned ? ' lifecycle-item--planned' : ''}`}
              key={stage.id}
            >
              <span className="lifecycle-marker" aria-hidden="true">
                {isPlanned ? '·' : index + 1}
              </span>
              <div className="lifecycle-content">
                <button
                  aria-controls={panelId}
                  aria-expanded={isExpanded}
                  className="lifecycle-trigger"
                  id={triggerId}
                  onClick={() => setExpandedStage(isExpanded ? null : stage.id)}
                  type="button"
                >
                  <span className="lifecycle-summary">
                    <strong>{stage.name}</strong>
                    {stage.date && (
                      <span className="lifecycle-date">
                        {stage.dateLabel}: {formatDate(stage.date)}
                      </span>
                    )}
                  </span>
                  <span className="lifecycle-trigger-meta">
                    <span className={`lifecycle-status lifecycle-status--${stage.status.toLowerCase()}`}>
                      {statusLabels[stage.status]}
                      {isPlanned && <span className="visually-hidden">, not available in MVP</span>}
                    </span>
                    <span aria-hidden="true" className="lifecycle-chevron">{isExpanded ? '−' : '+'}</span>
                  </span>
                </button>
                <div
                  aria-labelledby={triggerId}
                  className="lifecycle-details"
                  hidden={!isExpanded}
                  id={panelId}
                  role="region"
                >
                  {stage.details}
                </div>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
