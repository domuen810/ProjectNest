import { surveyPreviewUrl } from '../features/surveys/surveyTypes'
import { Link, useLocation } from 'react-router-dom'

export function projectLinks(projectId: string, workOrderId?: string) {
  const id = encodeURIComponent(projectId)
  return {
    Overview: '/projects/' + id,
    Surveys: workOrderId ? surveyPreviewUrl(workOrderId) : '/surveys/work-orders/preview?projectId=' + id,
    Drawings: '/drawings?projectId=' + id,
    Production: '/production?projectId=' + id,
    History: '/projects/' + id + '#timeline',
  }
}

type Section = keyof ReturnType<typeof projectLinks>

export default function ProjectTabs({ projectId, active, workOrderId }: {
  projectId: string; active: Section; workOrderId?: string
}) {
  const previous = useLocation().state?.survey
  const orderId = workOrderId ?? (previous?.projectId === projectId ? previous.workOrderId : undefined)
  const state = orderId ? { survey: { projectId, workOrderId: orderId } } : undefined
  return <nav className="project-sections" aria-label="Project sections">
    {Object.entries(projectLinks(projectId, orderId)).map(([name, url]) =>
      <Link key={name} to={url} state={state} aria-current={name === active ? 'page' : undefined}>{name}</Link>)}
  </nav>
}
