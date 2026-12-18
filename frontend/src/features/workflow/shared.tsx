import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import ProjectTabs from '../../components/ProjectTabs'
import { fetchRegister, getErrorMessage } from '../../lib/api'
import type { IdentityUser, RegisterProject } from '../../types'

export const stageKeys = ['InitialDesign', 'MallSigned', 'Construction', 'ProductionOrder']
export const label = (value: string) => value.replace(/([a-z])([A-Z])/g, '$1 $2')
export const stages = stageKeys.map(label)
export const card = 'bg-surface-container-lowest border border-outline-variant rounded-xl p-6 space-y-4'
export const field = 'block w-full mt-1 px-3 py-2 rounded-xl border border-outline-variant text-body-md focus:border-zinc-800 focus:ring-zinc-800'
export const button = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white border border-outline-variant text-label-lg hover:bg-[#dc2626] hover:text-white disabled:opacity-50'
export const primary = button + ' !bg-zinc-900 !text-white hover:!bg-red-600'
export const muted = 'text-body-sm text-on-surface-variant'
export const row = 'flex items-center justify-between flex-wrap gap-3'
export const heading = 'text-title-lg font-title-lg'
export const link = 'text-label-lg hover:underline hover:text-red-600'
export const revisionUrl = (id: string, stage: string) => '/drawings/new?' + new URLSearchParams({ projectId: id, stage })

export function can(user: IdentityUser | null, project: RegisterProject, area: 'drawings' | 'production', milestone?: string) {
  if (!user) return false
  const allowed = user.permissions.includes(area + '.manage') ||
    (user.permissions.includes(area + '.manage-assigned') && project.responsibleDesignerId === user.id)
  return allowed && (!milestone || user.systemRoleCodes.includes('ADMIN') || user.milestonePermissionCodes.includes(milestone))
}

export async function loadProject(id: string, signal: AbortSignal) {
  const project = (await fetchRegister(id, signal)).find(p => p.id === id)
  if (!project) throw new Error('Project unavailable.')
  return project
}

export function Load<T>({ load, children }: {
  load: (signal: AbortSignal) => Promise<T>
  children: (data: T, refresh: () => void) => ReactNode
}) {
  const [version, setVersion] = useState(0)
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const refresh = () => setVersion(v => v + 1)
  // The route outlet is keyed by record identity, so filtering does not repeat requests.
  useEffect(() => {
    const controller = new AbortController()
    setError('')
    setData(undefined)
    load(controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result)
    }).catch(e => { if (!controller.signal.aborted) setError(getErrorMessage(e)) })
    return () => controller.abort()
  }, [version])
  if (error) return <div role="alert" className={card}><p>{error}</p><button className={button} onClick={refresh}>Retry</button></div>
  if (data === undefined) return <p role="status" className={muted}>Loading…</p>
  return children(data, refresh)
}

export function useSave() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try { await action() }
    catch (e) { setError(getErrorMessage(e)) }
    finally { setBusy(false) }
  }
  const message = error && <p role="alert" className="sticky top-2 z-10 rounded-xl p-4 bg-red-50 text-red-800">{error}</p>
  return { busy, save, message }
}

export function Badge({ value }: { value: string }) {
  const tone = ['Approved', 'Completed'].includes(value) ? 'bg-emerald-50 text-emerald-700'
    : ['Blocked', 'Cancelled'].includes(value) ? 'bg-red-50 text-red-700'
    : ['Pending', 'Paused'].includes(value) ? 'bg-amber-50 text-amber-800' : 'bg-zinc-100 text-zinc-700'
  return <span className={'inline-flex px-2.5 py-1 rounded-lg text-label-md ' + tone}>{label(value)}</span>
}

export function ProjectHeader({ project, active, children }: {
  project: RegisterProject; active: 'Overview' | 'Surveys' | 'Drawings' | 'Production' | 'History'; children?: ReactNode
}) {
  return <>
    <div className={row}>
      <div className={muted}><Link to="/projects">Projects</Link> / {project.projectNumber} / {active}</div>
      {active === 'Drawings' && <Link className={link} to="/drawings">← Return to Drawings Register</Link>}
      {active === 'Production' && <Link className={link} to="/production">← Return to Production Register</Link>}
    </div>
    <section className={card}>
      <div className={row}>
        <div className="space-y-1">
          <div className="flex gap-3 items-center"><h2 className="text-headline-md font-headline-md">{project.projectNumber}</h2>
            <Badge value={['Active', 'Paused', 'Cancelled', 'Completed'][project.status] ?? 'Unknown'} /></div>
          <p className={muted}>{project.brandNameSnapshot} · {project.mallNameSnapshot} · Responsible Designer: {project.responsibleDesignerName || 'Unassigned'}</p>
        </div>
        {children}
      </div>
      <ProjectTabs active={active} projectId={project.id} />
    </section>
  </>
}
