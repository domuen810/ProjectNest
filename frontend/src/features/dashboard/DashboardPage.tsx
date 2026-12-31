import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import './overview.css'

type Project = { id: string; brandNameSnapshot: string; openingDate: string; status: number }
type Brand = { name: string; count: number }
type Stage = { projectId: string; status: string; stage: string }
type Survey = { workOrder: { status: string } }

async function load<T>(path: string, signal: AbortSignal, field?: string): Promise<T[] | null> {
  try {
    const response = await fetch('/api/' + path, { cache: 'no-store', signal })
    if (!response.ok) return null
    const data = await response.json()
    const rows = field ? data[field] : data
    return Array.isArray(rows) ? rows : null
  } catch {
    return null
  }
}

async function overview(signal: AbortSignal) {
  const [projects, brands, surveys, drawings, orders] = await Promise.all([
    load<Project>('projects/register', signal),
    load<{ name: string }>('project-reference/brands', signal),
    load<Survey>('surveys', signal, 'workOrders'),
    load<Stage>('drawings', signal),
    load<Stage>('production/orders', signal),
  ])
  const failed = Object.entries({ Projects: projects, Brands: brands, Surveys: surveys, Drawings: drawings, Production: orders })
    .filter(([, rows]) => !rows).map(([name]) => name)
  const counts = new Map((brands ?? []).map(brand => [brand.name, 0]))
  for (const { brandNameSnapshot: name } of projects ?? []) counts.set(name, (counts.get(name) ?? 0) + 1)
  const distribution = Array.from(counts, ([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))

  const now = new Date()
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const active = projects?.filter(project => project.status === 0)
  const upcoming = active?.filter(project => {
    const date = Date.parse(project.openingDate)
    return date >= today && date < today + 30 * 86400000
  }).length
  const started = new Set(drawings?.map(row => row.projectId))
  const finished = new Set([
    ...(drawings ?? []).filter(row => row.stage === 'ProductionOrder').map(row => row.projectId),
    ...(orders ?? []).filter(row => ['InProduction', 'Completed'].includes(row.status)).map(row => row.projectId),
  ])
  const designing = new Set([...started].filter(id => !finished.has(id)))
  const factory = new Set(orders?.filter(row => row.status === 'InProduction').map(row => row.projectId))
  const summary = [
    ['Total Projects', projects?.length, 'All projects including cancelled', '#47745f'],
    ['In Design', drawings && orders ? active?.filter(row => designing.has(row.id)).length : null, 'Active projects with design work underway', '#506f95'],
    ['In Production', orders ? projects?.filter(row => factory.has(row.id)).length : null, 'Projects with active factory orders'],
    ['Upcoming Opening', upcoming, 'Opening within the next 30 days'],
    ['Paused', projects?.filter(row => row.status === 1).length, '', '#a25858'],
    ['Completed', projects?.filter(row => row.status === 3).length, '', '#ad692f'],
  ] as const
  const workflow = [
    ['Surveys', 'Survey Work Orders', surveys?.filter(row => row.workOrder.status === 'InProgress').length,
      surveys?.filter(row => row.workOrder.status === 'Completed').length],
    ['Drawings', 'Project Drawing Progress', drawings && orders ? designing.size : null, drawings && orders ? finished.size : null],
    ['Production', 'Production Orders', orders?.filter(row => row.status === 'InProduction').length,
      orders?.filter(row => row.status === 'Completed').length],
  ] as const
  return { failed, summary, workflow, distribution: projects ? distribution : null }
}

// Split near half the project count along the longer edge of each rectangle.
type Tile = Brand & { left: number; top: number; width: number; height: number }

function tiles(rows: Brand[], ratio: number, left = 0, top = 0, width = 100, height = 100): Tile[] {
  if (!rows.length) return []
  if (rows.length === 1) return [{ ...rows[0], left, top, width, height }]
  const total = rows.reduce((sum, row) => sum + row.count, 0)
  let split = 1
  let weight = rows[0].count
  while (split < rows.length - 1 && Math.abs(total / 2 - weight - rows[split].count) < Math.abs(total / 2 - weight)) {
    weight += rows[split++].count
  }
  const horizontal = width * ratio >= height
  const w = horizontal ? width * weight / total : width
  const h = horizontal ? height : height * weight / total
  return [
    ...tiles(rows.slice(0, split), ratio, left, top, w, h),
    ...tiles(rows.slice(split), ratio, horizontal ? left + w : left, horizontal ? top : top + h,
      horizontal ? width - w : width, horizontal ? height : height - h),
  ]
}

function BrandMap({ rows }: { rows: Brand[] | null }) {
  const ref = useRef<HTMLDivElement>(null)
  const [ratio, setRatio] = useState(1.6)
  const positive = rows?.filter(row => row.count > 0) ?? []
  const empty = rows?.filter(row => !row.count) ?? []
  useLayoutEffect(() => {
    const element = ref.current!
    function resize() {
      const { width, height } = element.getBoundingClientRect()
      if (width && height) setRatio(width / height)
    }
    resize()
    if (!window.ResizeObserver) return
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    return () => observer.disconnect()
  }, [rows])
  return <div className="brand-list" role="region" aria-label="Projects by brand">
    <div className="brand-treemap" ref={ref} hidden={!positive.length}>
      {tiles(positive, ratio).map(({ name, count, left, top, width, height }) =>
        <Link key={name} className="brand-entry brand-tile" to={'/projects?' + new URLSearchParams({ brand: name })}
          title={name + ' · ' + count + (count === 1 ? ' project' : ' projects')}
          style={{ left: left + '%', top: top + '%', width: 'calc(' + width + '% - 4px)', height: 'calc(' + height + '% - 4px)' }}>
          <span>{name}</span><span>{count}</span>
        </Link>)}
    </div>
    <div className="brand-zero-grid" hidden={!!rows?.length && !empty.length}>
      {empty.map(({ name }) => <Link key={name} className="brand-entry" to={'/projects?' + new URLSearchParams({ brand: name })}>
        <span>{name}</span><span>0</span>
      </Link>)}
      {!rows?.length && <span className="brand-entry"><span>—</span><span>{rows ? 0 : '—'}</span></span>}
    </div>
  </div>
}

export default function DashboardPage() {
  const [data, setData] = useState<Awaited<ReturnType<typeof overview>>>()
  useEffect(() => {
    let controller: AbortController | undefined
    function refresh() {
      if (document.hidden) return
      controller?.abort()
      controller = new AbortController()
      const { signal } = controller
      void overview(signal).then(result => { if (!signal.aborted) setData(result) })
    }
    refresh()
    const timer = window.setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
    document.addEventListener('projectnest:refresh-overview', refresh)
    return () => {
      controller?.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      document.removeEventListener('projectnest:refresh-overview', refresh)
    }
  }, [])
  return <div className="company-overview">
    {!data && <p role="status">Loading…</p>}
    {!!data?.failed.length && <p role="status">Unable to load {data.failed.join(', ')}</p>}
    <div className="portfolio-panels">
      <section>
        <h2>Project Portfolio Summary</h2>
        <div className="overview-metrics">
          {data?.summary.map(([label, value, detail, color]) => <article key={label}>
            <div>{label}<strong style={{ color }}>{value ?? '—'}</strong></div>
            {detail && <p>{detail}</p>}
          </article>)}
        </div>
      </section>
      <section className="brand-distribution">
        <h2>Project Distribution by Brand</h2>
        {data && <BrandMap rows={data.distribution} />}
      </section>
    </div>
    <section>
      <h2>Workflow Overview</h2>
      <div className="overview-workflows">
        {data?.workflow.map(([label, detail, progress, completed]) => <article key={label}>
          <h3>{label}</h3>
          <p>{detail}</p>
          <div>In Progress<span>{progress ?? '—'}</span></div>
          <div>Completed<span>{completed ?? '—'}</span></div>
        </article>)}
      </div>
    </section>
  </div>
}
