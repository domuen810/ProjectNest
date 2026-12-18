import DrawingRegister from '../features/drawings/DrawingRegister'
import { bindDrawingSample, projects as drawingSamples } from '../features/drawings/drawingSamples'
import ProjectTabs, { projectLinks } from './ProjectTabs'
import { useEffect, useRef, useState, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import type { SurveyWorkspace } from '../types'
import SurveyEditor from '../features/surveys/SurveyEditor'
import SurveyPreview from '../features/surveys/SurveyPreview'
import { surveyPreviewUrl } from '../features/surveys/surveyTypes'
import { bindSurveyRegister } from '../features/surveys/surveyRegister'
import { useLocation, useNavigate, useParams } from 'react-router-dom'

function PreviewFrame({ src, title }: { src: string; title: string }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'slow' | 'error'>('loading')
  const navigate = useNavigate()
  const { pathname, search, state } = useLocation()
  const [register, setRegister] = useState<HTMLElement | null>(null)
  const [sections, setSections] = useState<HTMLElement | null>(null)
  const url = new URL(src, window.location.origin)
  const projectId = url.searchParams.get('projectId')
  const overview = url.pathname.endsWith('/05-project-overview.html')
  const [preview, setPreview] = useState<HTMLElement | null>(null)
  const [creation, setCreation] = useState<{
    mount: HTMLElement; workspace: SurveyWorkspace; projectId: string
  } | null>(null)
  const loadId = useRef(0)
  const showAnyway = useRef(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setStatus((current) => current === 'loading' ? 'slow' : current)
    }, 5000)
    return () => { window.clearTimeout(timer); loadId.current += 1 }
  }, [])

  function handleLoad(event: SyntheticEvent<HTMLIFrameElement>) {
    const doc = event.currentTarget.contentDocument
    setRegister(doc?.getElementById('drawing-register') ?? null)
    const sample = url.searchParams.get('sample')
    if (doc && sample) {
      const project = drawingSamples.find(item => item.number === sample)
      if (project) bindDrawingSample(doc, project)
    }
    const tabs = doc?.getElementById('project-sections')
    if (doc && tabs && projectId) {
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
      doc.querySelectorAll<HTMLAnchorElement>('a[href^="/drawings/new?"]').forEach(link => {
        const revision = new URL(link.href)
        revision.searchParams.set('projectId', projectId)
        link.href = revision.pathname + revision.search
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
      {status === 'loading' && <p className="stitch-frame-status" role="status">Loading preview…</p>}
      {(status === 'slow' || status === 'error') && (
        <div className="stitch-frame-status" role="alert">
          <div>
            <p>{status === 'slow' ? 'The preview is taking longer than expected to load.' : 'Unable to finish loading the preview.'}</p>
            <button type="button" onClick={() => { showAnyway.current = true; loadId.current += 1; setStatus('ready') }}>
              Show preview anyway
            </button>
          </div>
        </div>
      )}
      {register && createPortal(<DrawingRegister />, register)}
      {sections && projectId && createPortal(
        <ProjectTabs projectId={projectId} active={!overview ? 'Surveys' : url.hash ? 'History' : 'Overview'} />,
        sections,
      )}
      {creation && createPortal(
        <SurveyEditor workspace={creation.workspace} target={{ mode: 'create', projectId: creation.projectId }}
          onClose={() => setCreation(null)} onSaved={record => navigate(surveyPreviewUrl(record.workOrder.id))} />,
        creation.mount,
      )}
      {preview && createPortal(<SurveyPreview key={pathname + search} />, preview)}
      <iframe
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
  const sample = params.get('sample')
  return params.get('projectId') || drawingSamples.some(project => project.number === sample)
    ? <StitchScreen screen="08-project-drawings" title="08 — Project Drawings with Design Approval" />
    : <StitchScreen screen="08a-drawings-register" title="08a — Global Drawings Register" />
}

export function ProductionPreview() {
  const { orderId } = useParams()
  const { search } = useLocation()
  return orderId || new URLSearchParams(search).get('projectId')
    ? <StitchScreen screen="11-production-detail" title="11 — Production Order Detail" />
    : <StitchScreen screen="10-production-register" title="10 — Production Register" />
}

export default function StitchScreen({ screen, title }: { screen: string; title: string }) {
  const { search, hash } = useLocation()
  const { projectId, orderId } = useParams()
  const params = new URLSearchParams(search)
  const query = new URLSearchParams()
  const surveyDetail = screen === '07-survey-detail'
  const surveyRegister = screen === '06-surveys-register'
  const drawingPreview = screen === '08-project-drawings' || screen === '09-create-drawing'
  const selectedProject = params.get('projectId')
  const sample = params.get('sample')
  if (drawingPreview && !selectedProject && sample) query.set('sample', sample)
  const productionPreview = screen === '11-production-detail' || screen === '10b-create-production-order'
  if (screen === '11-production-detail' && orderId && /^PO-\d{4}-\d+$/.test(orderId)) query.set('order', orderId)
  if ((surveyRegister || drawingPreview || productionPreview) && selectedProject) query.set('projectId', selectedProject)
  const brand = params.get('brand')
  if (screen === '03-projects-register' && brand) query.set('brand', brand)
  const editing = screen === '04-create-project' && params.has('edit')
  if (editing) query.set('edit', params.get('edit') ?? '')
  if (screen === '05-project-overview' && projectId) query.set('projectId', projectId)
  const stage = params.get('stage')
  if (screen === '09-create-drawing' && stage) query.set('stage', stage)
  const timeline = screen === '05-project-overview' && hash === '#timeline'
  const src = `/stitch/screens/${screen}.html${query.size ? `?${query}` : ''}${timeline ? '#timeline' : ''}`

  return (
    <div className="stitch-preview-screen">
      {!surveyRegister && !surveyDetail && screen !== '08a-drawings-register' && <p className="stitch-preview-notice" role="note">
        {screen === '02-company-portfolio-overview'
          ? 'Overview uses live workspace data.'
          : screen === '03-projects-register'
          ? 'Project register uses live workspace data.'
          : screen === '12-stores-register'
          ? 'Stores and linked projects use live workspace data.'
          : ['13-brands-register', '14-malls-register', '13b-create-brand', '14b-create-mall'].includes(screen)
          ? 'Directory records use live workspace data.'
          : screen === '15-contacts-register'
          ? 'Saved Contacts uses live workspace data.'
          : screen === '04-create-project'
          ? `Project ${editing ? 'editing' : 'creation'} uses live workspace data.`
          : screen === '05-project-overview' && projectId
            ? 'Project details use live data. Sections marked as examples are previews.'
            : 'Preview only — this static screen uses sample content and is not connected to the workspace API.'}
      </p>}
      <PreviewFrame key={src} src={src} title={editing ? '04 — Edit Project' : title} />
    </div>
  )
}
