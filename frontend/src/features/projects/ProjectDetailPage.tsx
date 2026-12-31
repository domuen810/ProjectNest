import { useEffect, useState } from 'react'
import { useParams, useSearchParams, Navigate } from 'react-router-dom'
import ProjectTabs from '../../components/ProjectTabs'
import ProjectWorkspacePanel from './ProjectWorkspacePanel'
import { useIdentity } from '../identity/IdentityContext'
import ProjectLifecycleTimeline from './ProjectLifecycleTimeline'
import { fetchProject, fetchProjectLifecycleTimeline, getErrorMessage } from '../../lib/api'
import ProjectActivity from './ProjectActivity'
import './overview.css'
import type { Project, ProjectLifecycleTimeline as ProjectLifecycleTimelineData } from '../../types'

export default function ProjectDetailPage() {
  const { user } = useIdentity()
  const [revision, setRevision] = useState(0)
  const [params] = useSearchParams()
  const { projectId = params.get('projectId') ?? '' } = useParams()
  const [project, setProject] = useState<Project | null>(null)
  const [timeline, setTimeline] = useState<ProjectLifecycleTimelineData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [timelineError, setTimelineError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isTimelineLoading, setIsTimelineLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    setProject(null)
    setTimeline(null)
    setError(null)
    setTimelineError(null)
    setIsLoading(true)
    setIsTimelineLoading(true)

    async function loadProject() {
      try {
        setProject(await fetchProject(projectId, controller.signal))
      } catch (loadError: unknown) {
        if (!controller.signal.aborted) setError(getErrorMessage(loadError))
      } finally {
        if (!controller.signal.aborted) setIsLoading(false)
      }
    }

    async function loadTimeline() {
      try {
        setTimeline(await fetchProjectLifecycleTimeline(projectId, controller.signal))
      } catch (loadError: unknown) {
        if (!controller.signal.aborted) setTimelineError(getErrorMessage(loadError))
      } finally {
        if (!controller.signal.aborted) setIsTimelineLoading(false)
      }
    }

    if (projectId) void loadProject()
    if (projectId) void loadTimeline()
    return () => controller.abort()
  }, [projectId, revision])

  useEffect(() => {
    if (timeline && window.location.hash === '#timeline') document.getElementById('timeline')?.scrollIntoView?.()
  }, [timeline])

  if (!projectId) return <Navigate to="/projects" replace />
  return (
    <div className="page-stack">
      {isLoading && <div className="state-block">Loading project…</div>}
      {error && (
        <div className="alert alert-error" role="alert">
          <strong>Project could not be loaded</strong>
          <p>{error}</p>
        </div>
      )}
      {project && (
        <>
          <ProjectTabs projectId={project.id} project={project} active="Overview" />
          <ProjectWorkspacePanel key={project.id} project={project} manage={!!user?.permissions.includes('projects.manage')}
            refresh={() => setRevision(value => value + 1)}
          >
            {isTimelineLoading && (
              <section className="panel lifecycle-panel" aria-live="polite">
                <div className="state-block">Loading project lifecycle data…</div>
              </section>
            )}
            {timelineError && (
              <div className="alert alert-error" role="alert">
                <strong>Project lifecycle data could not be loaded</strong>
                <p>{timelineError}</p>
              </div>
            )}
            {timeline && (
              <section id="timeline" className="overview-card">
                <h2>Project Lifecycle Timeline</h2>
                <ProjectActivity project={project} timeline={timeline} />
                <details><summary>View stage details</summary>
                  <ProjectLifecycleTimeline project={project} timeline={timeline} />
                </details>
              </section>
            )}
          </ProjectWorkspacePanel>
        </>
      )}
    </div>
  )
}
