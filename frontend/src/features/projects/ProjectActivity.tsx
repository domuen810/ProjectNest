import { Link } from 'react-router-dom'
import { PaginatedWorkspaceTable } from '../../components/WorkspaceTable'
import { formatDateTime } from '../../lib/format'
import { surveyIdentifier, surveyPreviewUrl } from '../surveys/surveyTypes'
import type { Project, ProjectLifecycleTimeline } from '../../types'

function label(value: string) {
  return value.replace(/([a-z])([A-Z])/g, '$1 $2')
}

export default function ProjectActivity({ project, timeline }: { project: Project; timeline: ProjectLifecycleTimeline }) {
  const query = '?projectId=' + encodeURIComponent(project.id)
  const records = [
    ...timeline.surveyWorkOrders.map(order => ({
      stage: 'Survey', scope: surveyIdentifier(order.surveyNumber, project.projectNumber) + ' · ' + label(order.surveyType),
      progress: label(order.status), actor: order.createdByName, at: order.createdAt, url: surveyPreviewUrl(order.id),
    })),
    ...timeline.drawingRevisions.map(revision => ({
      stage: 'Drawing revision', scope: label(revision.stage), progress: revision.revisionNumber,
      actor: null, at: revision.createdAt, url: '/drawings' + query,
    })),
    ...timeline.productionOrders.flatMap(order => [
      { stage: 'Production order', scope: order.orderNumber, progress: label(order.status),
        actor: null, at: order.createdAt, url: '/production' + query },
      ...order.workshopProgress.flatMap(step => step.lastChangedAt ? [{
        stage: step.workshopName, scope: order.orderNumber, progress: label(step.status),
        actor: step.lastChangedByName, at: step.lastChangedAt, url: '/production' + query,
      }] : []),
    ]),
  ].sort((left, right) => right.at.localeCompare(left.at))

  return <PaginatedWorkspaceTable label="Project Lifecycle Timeline" columns={[
    ['Stage / Milestone', 'category'], ['Scope', 'description'], ['Progress / Confirmation', 'progress'],
    ['Actor', 'person'], ['Actual Time', 'datetime'], ['Reference', 'name'],
  ]} rows={records.length ? records.map((record, index) =>
    <tr key={index}><td>{record.stage}</td><td>{record.scope}</td><td>{record.progress}</td>
      <td>{record.actor || '—'}</td><td>{formatDateTime(record.at)}</td>
      <td><Link to={record.url}>View record</Link></td></tr>) :
    [<tr key="empty"><td colSpan={6}>No project activity recorded yet.</td></tr>]} />
}
