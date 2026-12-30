import DrawingRegister from '../features/drawings/DrawingRegister'
import { ProjectDrawingsPage } from '../features/drawings/DrawingPages'
import ProjectTabs, { projectLinks } from './ProjectTabs'
import { useEffect, useRef, useState, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import type { SurveyWorkspace } from '../types'
import SurveyEditor from '../features/surveys/SurveyEditor'
import SurveyPreview from '../features/surveys/SurveyPreview'
import { surveyPreviewUrl } from '../features/surveys/surveyTypes'
import { bindSurveyRegister } from '../features/surveys/surveyRegister'
import { bindPopupDismissal } from '../lib/popupDismissal'
import { RECORD_COUNTS_CHANGED_EVENT } from '../lib/api'
import { useLocation, useNavigate, useParams } from 'react-router-dom'

function PreviewFrame({ src, title }: { src: string; title: string }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'slow' | 'error'>('loading')
  const navigate = useNavigate()
  const { pathname, search, state } = useLocation()
  const [register, setRegister] = useState<HTMLElement | null>(null)
  const [overviewData, setOverviewData] = useState<{ id: string; projectNumber: string; brandNameSnapshot: string; mallNameSnapshot: string; status: number }>()
  const [sections, setSections] = useState<HTMLElement | null>(null)
  const url = new URL(src, window.location.origin)
  const projectId = url.searchParams.get('projectId')
  const overview = url.pathname.endsWith('/05-project-overview.html')
  const portfolio = url.pathname.endsWith('/02-company-portfolio-overview.html')
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [preview, setPreview] = useState<HTMLElement | null>(null)
  const [creation, setCreation] = useState<{
    mount: HTMLElement; workspace: SurveyWorkspace; projectId: string
  } | null>(null)
  const loadId = useRef(0)
  const cleanupPopups = useRef<() => void>(undefined)
  const showAnyway = useRef(false)

  useEffect(() => {
    if (!portfolio) return
    const refresh = () => frameRef.current?.contentDocument?.dispatchEvent(new Event('projectnest:refresh-overview'))
    window.addEventListener(RECORD_COUNTS_CHANGED_EVENT, refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener(RECORD_COUNTS_CHANGED_EVENT, refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [portfolio])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setStatus((current) => current === 'loading' ? 'slow' : current)
    }, 5000)
    return () => {
      window.clearTimeout(timer)
      loadId.current += 1
      cleanupPopups.current?.()
    }
  }, [])

  function handleLoad(event: SyntheticEvent<HTMLIFrameElement>) {
    const doc = event.currentTarget.contentDocument
    cleanupPopups.current?.()
    cleanupPopups.current = doc ? bindPopupDismissal(doc, event.currentTarget) : undefined
    if (doc?.documentElement && doc.head && !doc.documentElement.classList.contains('workspace-embedded')) {
      doc.documentElement.classList.add('workspace-embedded')
      // The parent shell owns navigation and account controls for every app route.
      for (const selector of ['body > aside, body > div > aside, body > dialog > aside', 'header']) {
        doc.querySelector<HTMLElement>(selector)?.style.setProperty('display', 'none', 'important')
      }
      if (!doc.head.querySelector('link[href$="/workspace-actions.css"]')) {
        const stylesheet = doc.createElement('link')
        stylesheet.rel = 'stylesheet'
        stylesheet.href = '/stitch/workspace-actions.css'
        doc.head.append(stylesheet)
      }
    }
    setRegister(doc?.getElementById('drawing-register') ?? null)
    const tabs = doc?.getElementById('project-sections')
    if (doc && tabs && projectId) {
      const header = doc.getElementById('project-overview-header')
      if (header) {
        const syncProject = () => {
          if (header.dataset.project) setOverviewData({ ...JSON.parse(header.dataset.project), id: projectId })
        }
        header.addEventListener('project-loaded', syncProject)
        syncProject()
      }
      tabs.hidden = false
      setSections(tabs)
    }
    if (doc && projectId) {
      const survey = state?.survey
      const links = projectLinks(projectId, survey?.projectId === projectId ? survey.workOrderId : undefined)
      doc.querySelectorAll<HTMLAnchorElement>('a[data-section]').forEach(link => {
        link.href = links[link.dataset.section as keyof typeof links]
        link.target = '_top'
      })
    }
    const mount = doc?.getElementById('survey-editor')
    if (doc && mount) {
      void bindSurveyRegister(doc, projectId,
        (workspace, projectId) => setCreation({ mount, workspace, projectId }))
    }
    setPreview(doc?.getElementById('survey-preview') ?? null)
    if (showAnyway.current) return
    const fonts = doc?.fonts
    const currentLoad = ++loadId.current
    if (!fonts) {
      setStatus('error')
      return
    }

    void fonts.ready.then(
      () => { if (loadId.current === currentLoad) setStatus('ready') },
      () => { if (loadId.current === currentLoad) setStatus('error') },
    )
  }

  return (
    <div aria-busy={status === 'loading'} className="stitch-frame-container">
      {status === 'loading' && <p className="stitch-frame-status" role="status">Loading page…</p>}
      {(status === 'slow' || status === 'error') && (
        <div className="stitch-frame-status" role="alert">
          <div>
            <p>{status === 'slow' ? 'The page is taking longer than expected to load.' : 'Unable to finish loading the page.'}</p>
            <button type="button" onClick={() => { showAnyway.current = true; loadId.current += 1; setStatus('ready') }}>
              Show page anyway
            </button>
          </div>
        </div>
      )}
      {register && createPortal(<DrawingRegister />, register)}
      {sections && projectId && createPortal(
        <ProjectTabs project={overview && overviewData?.id === projectId ? overviewData : undefined} projectId={projectId} active={overview ? 'Overview' : 'Surveys'} />,
        sections,
      )}
      {creation && createPortal(
        <SurveyEditor workspace={creation.workspace} target={{ mode: 'create', projectId: creation.projectId }}
          onClose={() => setCreation(null)} onSaved={record => navigate(surveyPreviewUrl(record.workOrder.id))} />,
        creation.mount,
      )}
      {preview && createPortal(<SurveyPreview key={pathname + search} />, preview)}
      <iframe
        ref={frameRef}
        aria-hidden={status !== 'ready'}
        className="stitch-screen-frame"
        loading="eager"
        onError={() => { if (!showAnyway.current) { loadId.current += 1; setStatus('error') } }}
        onLoad={handleLoad}
        src={src}
        tabIndex={status === 'ready' ? undefined : -1}
        title={title}
      />
    </div>
  )
}

export function DrawingsPreview() {
  const params = new URLSearchParams(useLocation().search)
  const projectId = params.get('projectId')
  return projectId
    ? <ProjectDrawingsPage projectId={projectId} />
    : <StitchScreen screen="08a-drawings-register" title="08a — Global Drawings Register" />
}

export default function StitchScreen({ screen, title }: { screen: string; title: string }) {
  const { search, hash } = useLocation()
  const { projectId } = useParams()
  const params = new URLSearchParams(search)
  const query = new URLSearchParams()
  const surveyRegister = screen === '06-surveys-register'
  const selectedProject = params.get('projectId')
  if (surveyRegister && selectedProject) query.set('projectId', selectedProject)
  const brand = params.get('brand')
  if (screen === '03-projects-register' && brand) query.set('brand', brand)
  const editing = screen === '04-create-project' && params.has('edit')
  if (editing) query.set('edit', params.get('edit') ?? '')
  if (screen === '05-project-overview' && projectId) query.set('projectId', projectId)
  const timeline = screen === '05-project-overview' && hash === '#timeline'
  const src = `/stitch/screens/${screen}.html${query.size ? `?${query}` : ''}${timeline ? '#timeline' : ''}`

  return (
    <div className="stitch-preview-screen">
      <PreviewFrame key={src} src={src} title={editing ? '04 — Edit Project' : title} />
    </div>
  )
}
