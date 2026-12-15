import { useEffect, useRef, useState, type SyntheticEvent } from 'react'
import { useLocation, useParams } from 'react-router-dom'

function PreviewFrame({ src, title }: { src: string; title: string }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'slow' | 'error'>('loading')
  const loadId = useRef(0)
  const showAnyway = useRef(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setStatus((current) => current === 'loading' ? 'slow' : current)
    }, 5000)
    return () => { window.clearTimeout(timer); loadId.current += 1 }
  }, [])

  function handleLoad(event: SyntheticEvent<HTMLIFrameElement>) {
    if (showAnyway.current) return
    const fonts = event.currentTarget.contentDocument?.fonts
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

export default function StitchScreen({ screen, title }: { screen: string; title: string }) {
  const { search } = useLocation()
  const { projectId } = useParams()
  const params = new URLSearchParams(search)
  const query = new URLSearchParams()
  const brand = params.get('brand')
  if (screen === '03-projects-register' && brand) query.set('brand', brand)
  const editing = screen === '04-create-project' && params.has('edit')
  if (editing) query.set('edit', params.get('edit') ?? '')
  if (screen === '05-project-overview' && projectId) query.set('projectId', projectId)
  const stage = params.get('stage')
  if (screen === '09-create-drawing' && stage) query.set('stage', stage)
  const src = `/stitch/screens/${screen}.html${query.size ? `?${query}` : ''}`

  return (
    <div className="stitch-preview-screen">
      <p className="stitch-preview-notice" role="note">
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
      </p>
      <PreviewFrame key={src} src={src} title={editing ? '04 — Edit Project' : title} />
    </div>
  )
}
