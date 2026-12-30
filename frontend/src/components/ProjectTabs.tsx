import { surveyPreviewUrl } from '../features/surveys/surveyTypes'
import { createContext, useContext, useLayoutEffect, useEffect, useState, type ReactNode } from 'react'
import { fetchProject } from '../lib/api'
import { Link, useLocation, matchPath } from 'react-router-dom'

export function projectLinks(projectId: string, workOrderId?: string) {
  const id = encodeURIComponent(projectId)
  return {
    Overview: '/projects/' + id,
    Surveys: workOrderId ? surveyPreviewUrl(workOrderId) : '/surveys/work-orders/preview?projectId=' + id,
    Drawings: '/drawings?projectId=' + id,
    Production: '/production?projectId=' + id,
  }
}

const projectStatuses = ['Active', 'Paused', 'Cancelled', 'Completed']

type Section = keyof ReturnType<typeof projectLinks>

type HeaderProps = {
  project?: { projectNumber: string; brandNameSnapshot: string; mallNameSnapshot: string; status?: number }
  projectId: string
  active: Section
  workOrderId?: string
}

const HeaderContext = createContext<((props: HeaderProps) => void) | null>(null)

export function ProjectWorkspace({ children }: { children: ReactNode }) {
  const { pathname, search, state } = useLocation()
  const [header, setHeader] = useState<HeaderProps>()
  const query = new URLSearchParams(search)
  const survey = pathname.startsWith('/surveys/work-orders/')
  const overview = matchPath('/projects/:projectId', pathname)?.params.projectId
  const active = survey ? 'Surveys' : pathname === '/drawings' ? 'Drawings'
    : pathname === '/production' ? 'Production' : 'Overview'
  const order = query.get('workOrderId') ?? pathname.split('/')[3]
  const surveyProject = order && state?.survey?.workOrderId === order ? state.survey.projectId
    : header?.workOrderId === order ? header?.projectId : undefined
  const id = overview ?? query.get('projectId') ?? (survey ? surveyProject : undefined)
  const selectedOrder = order === 'preview' ? header?.projectId === id ? header?.workOrderId : undefined : order
  const scoped = (overview && overview !== 'new') || pathname === '/project' || survey ||
    (active !== 'Overview' && query.has('projectId'))
  if (!scoped) return children
  return <HeaderContext.Provider value={setHeader}>
    {id && <div className="workspace-top">
      <ProjectHeading projectId={id} active={active} project={header?.projectId === id ? header?.project : undefined}
        workOrderId={survey ? selectedOrder : undefined} />
    </div>}
    {children}
  </HeaderContext.Provider>
}

export default function ProjectTabs(props: HeaderProps) {
  const publish = useContext(HeaderContext)
  const { projectId, project, active, workOrderId } = props
  useLayoutEffect(() => {
    publish?.({ projectId, project, active, workOrderId })
  }, [publish, projectId, project, active, workOrderId])
  return publish ? null : <ProjectHeading {...props} />
}

function ProjectHeading({ projectId, active, workOrderId, project }: HeaderProps) {
  const previous = useLocation().state?.survey
  const orderId = workOrderId ?? (previous?.projectId === projectId ? previous.workOrderId : undefined)
  const state = orderId ? { survey: { projectId, workOrderId: orderId } } : undefined
  const [loaded, setLoaded] = useState<Awaited<ReturnType<typeof fetchProject>>>()
  useEffect(() => {
    if (!project || project.status != null) return
    const controller = new AbortController()
    fetchProject(projectId, controller.signal).then(value => {
      if (!controller.signal.aborted) setLoaded(value)
    }).catch(() => setLoaded(undefined))
    return () => controller.abort()
  }, [projectId, project?.projectNumber, project?.status])
  const current = project?.status != null ? project : loaded?.id === projectId ? loaded : project
  return <div className="project-workspace-heading">
    <div className="project-workspace-title">
      <Link to="/projects" aria-label="Projects">← Projects</Link>
      <h2>{current && current.projectNumber + ' · ' + current.brandNameSnapshot + ' – ' + current.mallNameSnapshot}</h2>
      {current?.status != null && <span data-status={projectStatuses[current.status]}>{projectStatuses[current.status]}</span>}
    </div>
    <nav className="project-sections"  aria-label="Project sections">
    {Object.entries(projectLinks(projectId, orderId)).map(([name, url]) =>
      <Link key={name} to={url} state={state} aria-current={name === active ? 'page' : undefined}>{name}</Link>)}
    </nav>
  </div>
}
