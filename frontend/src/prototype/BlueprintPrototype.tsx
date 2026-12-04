import { useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useParams } from 'react-router-dom'
import './blueprint.css'

type ProjectStatus = 'Active' | 'Paused' | 'Completed' | 'Cancelled'

type SampleProject = {
  id: string
  number: string
  brand: string
  mall: string
  storeCode: string
  floor: string
  shopNumber: string
  nature: 'New' | 'Renovation'
  category: 'Permanent counter' | 'Independent beauty room'
  openingDate: string
  designer: string | null
  status: ProjectStatus
  brandShare: number
  mallShare: number
  initialArea: number
  measuredArea: number | null
  counterType: string | null
  integratedBeautyRoom: boolean | null
  temporaryCounter: boolean
  requirements: string
}

const sampleProjects: SampleProject[] = [
  {
    id: 'pn-26-041',
    number: 'PN-26-041',
    brand: 'Morrow Beauty',
    mall: 'North Quay Centre',
    storeCode: 'L2 · 214',
    floor: 'Level 2',
    shopNumber: '214',
    nature: 'New',
    category: 'Permanent counter',
    openingDate: '15 Mar 2027',
    designer: 'S. Chen',
    status: 'Active',
    brandShare: 70,
    mallShare: 30,
    initialArea: 42,
    measuredArea: 44,
    counterType: 'Full island',
    integratedBeautyRoom: true,
    temporaryCounter: false,
    requirements:
      'New permanent counter for the North Quay opening. Confirm the final service-zone dimensions against the Store location before production.',
  },
  {
    id: 'pn-26-038',
    number: 'PN-26-038',
    brand: 'Field & Form',
    mall: 'Cedar House',
    storeCode: 'G · 018',
    floor: 'Ground',
    shopNumber: '018',
    nature: 'Renovation',
    category: 'Permanent counter',
    openingDate: '08 Feb 2027',
    designer: 'A. Patel',
    status: 'Active',
    brandShare: 60,
    mallShare: 40,
    initialArea: 36,
    measuredArea: null,
    counterType: 'Wall counter',
    integratedBeautyRoom: false,
    temporaryCounter: true,
    requirements: 'Renovate the existing counter while retaining the current service access.',
  },
  {
    id: 'pn-26-032',
    number: 'PN-26-032',
    brand: 'Morrow Beauty',
    mall: 'Westgate Galleria',
    storeCode: 'L1 · 106',
    floor: 'Level 1',
    shopNumber: '106',
    nature: 'New',
    category: 'Independent beauty room',
    openingDate: '21 Jan 2027',
    designer: null,
    status: 'Active',
    brandShare: 50,
    mallShare: 50,
    initialArea: 58,
    measuredArea: null,
    counterType: null,
    integratedBeautyRoom: null,
    temporaryCounter: false,
    requirements: 'Independent room layout to be confirmed after the initial site survey.',
  },
  {
    id: 'pn-26-027',
    number: 'PN-26-027',
    brand: 'Atelier Vale',
    mall: 'North Quay Centre',
    storeCode: 'L1 · 108',
    floor: 'Level 1',
    shopNumber: '108',
    nature: 'Renovation',
    category: 'Permanent counter',
    openingDate: '03 Dec 2026',
    designer: 'M. Rivera',
    status: 'Paused',
    brandShare: 65,
    mallShare: 35,
    initialArea: 31,
    measuredArea: 31,
    counterType: 'Half island',
    integratedBeautyRoom: false,
    temporaryCounter: false,
    requirements: 'Renovation scope recorded; timing is pending confirmation.',
  },
  {
    id: 'pn-26-019',
    number: 'PN-26-019',
    brand: 'Field & Form',
    mall: 'Harbour Arcade',
    storeCode: 'G · 044',
    floor: 'Ground',
    shopNumber: '044',
    nature: 'New',
    category: 'Permanent counter',
    openingDate: '18 Nov 2026',
    designer: 'A. Patel',
    status: 'Completed',
    brandShare: 80,
    mallShare: 20,
    initialArea: 27,
    measuredArea: 27,
    counterType: 'Combined counter',
    integratedBeautyRoom: false,
    temporaryCounter: false,
    requirements: 'New permanent counter; final measured area recorded.',
  },
  {
    id: 'pn-26-011',
    number: 'PN-26-011',
    brand: 'Atelier Vale',
    mall: 'Cedar House',
    storeCode: 'L2 · 221',
    floor: 'Level 2',
    shopNumber: '221',
    nature: 'Renovation',
    category: 'Independent beauty room',
    openingDate: '28 Oct 2026',
    designer: 'S. Chen',
    status: 'Cancelled',
    brandShare: 55,
    mallShare: 45,
    initialArea: 49,
    measuredArea: null,
    counterType: null,
    integratedBeautyRoom: null,
    temporaryCounter: false,
    requirements: 'Illustrative cancelled Project record.',
  },
]

const workflowSteps = [
  { index: '01', title: 'Site survey', description: 'Work orders and multiple visits' },
  { index: '02', title: 'Drawing revisions', description: 'Project-scoped history and files' },
  { index: '03', title: 'Production', description: 'Orders and workshop progress' },
]

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    projects: <><rect x="3" y="4" width="18" height="16" rx="1" /><path d="M7 8h10M7 12h6M7 16h8" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2" /></>,
    grid: <><rect x="3" y="3" width="8" height="8" /><rect x="13" y="3" width="8" height="8" /><rect x="3" y="13" width="8" height="8" /><rect x="13" y="13" width="8" height="8" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    chevron: <path d="m8 10 4 4 4-4" />,
    file: <><path d="M5 3h9l5 5v13H5z" /><path d="M14 3v6h5M8 13h8M8 17h6" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>,
  }

  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name] ?? paths.grid}
    </svg>
  )
}

function Wordmark() {
  return (
    <span className="blueprint-wordmark">
      <span className="blueprint-mark" aria-hidden="true"><i /><i /><i /></span>
      <span className="blueprint-brand-name">project<span>nest</span></span>
    </span>
  )
}

function SampleFlag() {
  return <span className="blueprint-sample-flag"><i /> Prototype data · not connected to API</span>
}

function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <span className={`blueprint-status blueprint-status-${status.toLowerCase()}`}><i />{status}</span>
}

function PageEyebrow({ children }: { children: React.ReactNode }) {
  return <p className="blueprint-eyebrow">{children}</p>
}

function PageHeading({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string
  title: React.ReactNode
  description: string
  actions?: React.ReactNode
}) {
  return (
    <header className="blueprint-page-heading">
      <div>
        <PageEyebrow>{eyebrow}</PageEyebrow>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions && <div className="blueprint-heading-actions">{actions}</div>}
    </header>
  )
}

function ButtonLink({ to, children, secondary = false }: { to: string; children: React.ReactNode; secondary?: boolean }) {
  return <Link className={`blueprint-button ${secondary ? 'blueprint-button-secondary' : ''}`} to={to}>{children}</Link>
}

function BlueprintShell() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="blueprint-prototype">
      {menuOpen && <button className="blueprint-scrim" onClick={() => setMenuOpen(false)} aria-label="Close navigation" />}
      <aside id="blueprint-sidebar" className={`blueprint-sidebar ${menuOpen ? 'blueprint-sidebar-open' : ''}`}>
        <Link className="blueprint-brand-link" to="/prototype" onClick={() => setMenuOpen(false)}><Wordmark /></Link>
        <div className="blueprint-workspace-switcher">
          <span className="blueprint-workspace-avatar">N</span>
          <span><strong>Northstar Retail</strong><small>Operations workspace</small></span>
          <Icon name="chevron" size={15} />
        </div>
        <nav className="blueprint-nav" aria-label="Prototype navigation">
          <PageEyebrow>Workspace</PageEyebrow>
          <NavLink end className={({ isActive }) => `blueprint-nav-link ${isActive ? 'is-active' : ''}`} to="/prototype" onClick={() => setMenuOpen(false)}>
            <Icon name="home" /><span>Overview</span>
          </NavLink>
          <NavLink className={({ isActive }) => `blueprint-nav-link ${isActive ? 'is-active' : ''}`} to="/prototype/projects" onClick={() => setMenuOpen(false)}>
            <Icon name="projects" /><span>Projects</span><span className="blueprint-nav-count">{sampleProjects.length}</span>
          </NavLink>

          <div className="blueprint-nav-section">
            <PageEyebrow>Project lifecycle</PageEyebrow>
            <div className="blueprint-preview-link"><Icon name="pin" /><span>Site surveys</span><em>Preview</em></div>
            <div className="blueprint-preview-link"><Icon name="file" /><span>Drawings</span><em>Preview</em></div>
            <div className="blueprint-preview-link"><Icon name="layers" /><span>Production</span><em>Preview</em></div>
          </div>
        </nav>
        <div className="blueprint-sidebar-bottom">
          <div className="blueprint-presence"><span /> Presentation environment</div>
          <Link to="/" className="blueprint-exit-link" onClick={() => setMenuOpen(false)}>← Return to application</Link>
        </div>
      </aside>

      <div className="blueprint-main">
        <header className="blueprint-topbar">
          <button className="blueprint-menu-button" onClick={() => setMenuOpen(true)} aria-label="Open navigation" aria-expanded={menuOpen} aria-controls="blueprint-sidebar">
            <Icon name="menu" />
          </button>
          <div className="blueprint-breadcrumb"><span>Northstar Retail</span><b>/</b><strong>Blueprint Ledger</strong></div>
          <SampleFlag />
        </header>
        <main className="blueprint-content"><Outlet /></main>
      </div>
    </div>
  )
}

function SummaryStat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="blueprint-summary-stat">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  )
}

function ProjectTable({ projects, compact = false }: { projects: SampleProject[]; compact?: boolean }) {
  return (
    <div className={`blueprint-table-wrap ${compact ? 'blueprint-table-wrap-compact' : 'blueprint-table-wrap-register'}`}>
      <table className={`blueprint-table ${compact ? 'blueprint-table-compact' : ''}`}>
        <thead>
          <tr>
            <th>Project</th><th>Store location</th><th>Scope</th><th>Opening</th><th>Designer</th><th>Status</th>
          </tr>
        </thead>
        <tbody>
          {projects.map((project) => (
            <tr key={project.id}>
              <td>
                <Link className="blueprint-project-number" to={`/prototype/projects/${project.id}`}>{project.number}</Link>
                <span className="blueprint-cell-secondary">{project.brand}</span>
              </td>
              <td>
                <strong>{project.mall}</strong>
                <span className="blueprint-cell-secondary">{project.storeCode} · {project.floor}</span>
              </td>
              <td>
                <strong>{project.nature}</strong>
                <span className="blueprint-cell-secondary">{project.category}</span>
              </td>
              <td className="blueprint-date-cell">{project.openingDate}</td>
              <td>{project.designer ?? <span className="blueprint-unassigned">Unassigned</span>}</td>
              <td><ProjectStatusBadge status={project.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={`blueprint-mobile-records ${compact ? 'blueprint-mobile-records-compact' : ''}`}>
        {projects.map((project) => (
          <Link className="blueprint-mobile-record" to={`/prototype/projects/${project.id}`} key={project.id}>
            <div className="blueprint-mobile-record-top">
              <span className="blueprint-project-number">{project.number}</span>
              <ProjectStatusBadge status={project.status} />
            </div>
            <div className="blueprint-mobile-record-location">
              <strong>{project.brand}</strong>
              <span>{project.mall} · {project.storeCode}</span>
            </div>
            <div className="blueprint-mobile-record-meta">
              <span><small>Scope</small><strong>{project.nature} · {project.category}</strong></span>
              <span><small>Opening</small><strong>{project.openingDate}</strong></span>
              {!compact && <span><small>Designer</small><strong>{project.designer ?? 'Unassigned'}</strong></span>}
            </div>
          </Link>
        ))}
      </div>
      {projects.length === 0 && <div className="blueprint-empty">No illustrative Projects match these filters.</div>}
    </div>
  )
}

export function PrototypeDashboard() {
  const activeCount = sampleProjects.filter((project) => project.status === 'Active').length
  const unassignedCount = sampleProjects.filter((project) => project.designer === null).length
  const completedCount = sampleProjects.filter((project) => project.status === 'Completed').length

  return (
    <div className="blueprint-page">
      <PageHeading
        eyebrow="Portfolio / Operations brief"
        title={<>A clear view<br />of work in motion.</>}
        description="Project records connected to the places, people and decisions that move retail fit-outs forward."
        actions={<ButtonLink to="/prototype/projects">Open project register <Icon name="arrow" size={16} /></ButtonLink>}
      />

      <section className="blueprint-ledger-panel" aria-label="Illustrative portfolio snapshot">
        <div className="blueprint-ledger-heading">
          <div><PageEyebrow>Portfolio snapshot <span>·</span> illustrative records</PageEyebrow><h2>Work, at a glance.</h2></div>
          <span className="blueprint-ledger-stamp">SAMPLE / 06</span>
        </div>
        <div className="blueprint-stats">
          <SummaryStat label="Projects in register" value={String(sampleProjects.length).padStart(2, '0')} note="Illustrative records" />
          <SummaryStat label="Active" value={String(activeCount).padStart(2, '0')} note="Project status" />
          <SummaryStat label="Designer to assign" value={String(unassignedCount).padStart(2, '0')} note="Unassigned at creation" />
          <SummaryStat label="Completed" value={String(completedCount).padStart(2, '0')} note="Project status" />
        </div>
        <div className="blueprint-ledger-foot"><span>STATUS DATA IS STATIC PRESENTATION CONTENT</span><span>NO API REQUESTS ARE MADE IN THIS PROTOTYPE</span></div>
      </section>

      <div className="blueprint-dashboard-grid">
        <section className="blueprint-section blueprint-recent-section">
          <div className="blueprint-section-heading">
            <div><PageEyebrow>Recent records <span className="blueprint-live-tag">Sample</span></PageEyebrow><h2>Project register</h2></div>
            <Link className="blueprint-text-link" to="/prototype/projects">All Projects <Icon name="arrow" size={15} /></Link>
          </div>
          <ProjectTable projects={sampleProjects.slice(0, 4)} compact />
        </section>

        <aside className="blueprint-lifecycle">
          <div className="blueprint-section-heading">
            <div><PageEyebrow>Documented workflow</PageEyebrow><h2>From brief to floor</h2></div>
            <span className="blueprint-preview-stamp">API PREVIEW</span>
          </div>
          <p className="blueprint-lifecycle-note">Workflow stages are shown for orientation only. This prototype contains no survey, drawing or production records.</p>
          <ol className="blueprint-workflow-list">
            {workflowSteps.map((step) => (
              <li key={step.index}>
                <span className="blueprint-workflow-index">{step.index}</span>
                <div><strong>{step.title}</strong><small>{step.description}</small></div>
                <span className="blueprint-workflow-arrow">↗</span>
              </li>
            ))}
          </ol>
          <div className="blueprint-sidebar-note"><Icon name="file" size={16} /><span>Projects and Stores are the only live API modules in the application.</span></div>
        </aside>
      </div>

      <footer className="blueprint-page-footnote">
        <span>BLUEPRINT LEDGER · VISUAL REVIEW</span>
        <span>All business records above are fictional sample data.</span>
      </footer>
    </div>
  )
}

export function PrototypeProjects() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'All statuses' | ProjectStatus>('All statuses')
  const filteredProjects = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    return sampleProjects.filter((project) => {
      const matchesStatus = status === 'All statuses' || project.status === status
      const searchable = [
        project.number,
        project.brand,
        project.mall,
        project.storeCode,
        project.designer ?? '',
      ].join(' ').toLowerCase()
      return matchesStatus && (!normalizedQuery || searchable.includes(normalizedQuery))
    })
  }, [query, status])

  return (
    <div className="blueprint-page">
      <PageHeading
        eyebrow="Portfolio / Project register"
        title="Projects"
        description="A single register for Store-linked fit-out work, from the first brief through delivery."
        actions={<ButtonLink to="/prototype">Portfolio overview <Icon name="arrow" size={16} /></ButtonLink>}
      />

      <section className="blueprint-register" aria-label="Illustrative Project register">
        <div className="blueprint-register-toolbar">
          <div className="blueprint-register-title">
            <div><PageEyebrow>Project index <span>·</span> presentation records</PageEyebrow><h2>All projects <span>{String(filteredProjects.length).padStart(2, '0')}</span></h2></div>
            <p>Sorted by Project number <b>↓</b></p>
          </div>
          <div className="blueprint-controls">
            <label className="blueprint-search">
              <Icon name="search" size={17} />
              <span className="blueprint-visually-hidden">Search Projects</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search number, Brand, Mall…" />
            </label>
            <label className="blueprint-filter">
              <span className="blueprint-visually-hidden">Filter by Project status</span>
              <select value={status} onChange={(event) => setStatus(event.target.value as 'All statuses' | ProjectStatus)}>
                <option>All statuses</option>
                <option>Active</option><option>Paused</option><option>Completed</option><option>Cancelled</option>
              </select>
            </label>
          </div>
        </div>
        <ProjectTable projects={filteredProjects} />
        <div className="blueprint-register-footer">
          <span>Showing {String(filteredProjects.length).padStart(2, '0')} of {String(sampleProjects.length).padStart(2, '0')} fictional records</span>
          <span>Sample content only <i /> Not connected to Project API</span>
        </div>
      </section>
      <footer className="blueprint-page-footnote">
        <span>REGISTER / PROJECTS</span>
        <span>Project nature and category are independent fields.</span>
      </footer>
    </div>
  )
}

function DetailValue({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="blueprint-detail-value"><dt>{label}</dt><dd>{children}</dd></div>
}

export function PrototypeProjectDetail() {
  const { projectId = '' } = useParams()
  const project = sampleProjects.find((item) => item.id === projectId)

  if (!project) {
    return (
      <div className="blueprint-page">
        <PageHeading eyebrow="Portfolio / Project record" title="Record not found" description="This sample Project is not included in the visual prototype." />
        <ButtonLink to="/prototype/projects" secondary>← Back to project register</ButtonLink>
      </div>
    )
  }

  return (
    <div className="blueprint-page blueprint-detail-page">
      <div className="blueprint-detail-breadcrumb">
        <Link to="/prototype/projects">Projects</Link><span>/</span><span>{project.number}</span>
        <span className="blueprint-detail-sample">SAMPLE RECORD</span>
      </div>

      <header className="blueprint-project-cover">
        <div className="blueprint-cover-topline"><PageEyebrow>Project record <span>·</span> Store fit-out</PageEyebrow><ProjectStatusBadge status={project.status} /></div>
        <div className="blueprint-cover-main">
          <div>
            <h1>{project.number}</h1>
            <p className="blueprint-cover-location"><strong>{project.brand}</strong><span>at</span>{project.mall}<i />{project.storeCode}</p>
          </div>
          <div className="blueprint-cover-nature"><span>{project.nature}</span><b>{project.category}</b></div>
        </div>
        <div className="blueprint-cover-meta">
          <div><span>OPENING DATE</span><strong>{project.openingDate}</strong></div>
          <div><span>RESPONSIBLE DESIGNER</span><strong>{project.designer ?? 'Not assigned'}</strong></div>
          <div><span>STORE LOCATION</span><strong>{project.floor} · {project.shopNumber}</strong></div>
          <div><span>RECORD ID</span><code>{project.id.toUpperCase()}</code></div>
        </div>
      </header>

      <div className="blueprint-detail-layout">
        <div className="blueprint-detail-main">
          <section className="blueprint-detail-section">
            <div className="blueprint-section-heading blueprint-section-heading-ruled"><div><PageEyebrow>01 / Project brief</PageEyebrow><h2>Requirements</h2></div><Icon name="file" size={19} /></div>
            <p className="blueprint-brief">{project.requirements}</p>
            <dl className="blueprint-detail-grid">
              <DetailValue label="Initial area">{project.initialArea} m²</DetailValue>
              <DetailValue label="Measured area">{project.measuredArea == null ? 'Not recorded' : `${project.measuredArea} m²`}</DetailValue>
              <DetailValue label="Project nature">{project.nature}</DetailValue>
              <DetailValue label="Project category">{project.category}</DetailValue>
            </dl>
          </section>

          <section className="blueprint-detail-section">
            <div className="blueprint-section-heading blueprint-section-heading-ruled"><div><PageEyebrow>02 / Commercial allocation</PageEyebrow><h2>Brand & Mall shares</h2></div><span className="blueprint-allocation-total">100% total</span></div>
            <div className="blueprint-allocation">
              <div className="blueprint-allocation-bar" aria-label={`Brand ${project.brandShare} percent, Mall ${project.mallShare} percent`}>
                <span style={{ width: `${project.brandShare}%` }} /><i style={{ width: `${project.mallShare}%` }} />
              </div>
              <div className="blueprint-allocation-legend">
                <div><span className="blueprint-legend-mark blueprint-legend-brand" /><span><small>Brand</small><strong>{project.brandShare}%</strong></span></div>
                <div><span className="blueprint-legend-mark blueprint-legend-mall" /><span><small>Mall</small><strong>{project.mallShare}%</strong></span></div>
              </div>
              <p>Cost allocation shares · not contract instalments</p>
            </div>
          </section>

          <section className="blueprint-detail-section">
            <div className="blueprint-section-heading blueprint-section-heading-ruled"><div><PageEyebrow>03 / Fit-out configuration</PageEyebrow><h2>Location & setup</h2></div><Icon name="pin" size={19} /></div>
            <dl className="blueprint-detail-grid">
              <DetailValue label="Mall">{project.mall}</DetailValue>
              <DetailValue label="Store">{project.storeCode}</DetailValue>
              <DetailValue label="Counter type">{project.counterType ?? 'Not applicable'}</DetailValue>
              <DetailValue label="Integrated beauty room">{project.integratedBeautyRoom == null ? 'Not specified' : project.integratedBeautyRoom ? 'Yes' : 'No'}</DetailValue>
              <DetailValue label="Temporary counter">{project.temporaryCounter ? 'Required' : 'Not required'}</DetailValue>
              <DetailValue label="Status">{project.status}</DetailValue>
            </dl>
          </section>
        </div>

        <aside className="blueprint-detail-aside">
          <section className="blueprint-aside-card">
            <PageEyebrow>Connected work</PageEyebrow>
            <h2>Project lifecycle</h2>
            <p>Related workflows are part of the documented Project record. These modules are not connected in this prototype.</p>
            <ul className="blueprint-related-list">
              <li><span><Icon name="pin" size={16} /> Site surveys</span><em>API preview</em></li>
              <li><span><Icon name="file" size={16} /> Drawing revisions</span><em>API preview</em></li>
              <li><span><Icon name="layers" size={16} /> Production orders</span><em>API preview</em></li>
            </ul>
          </section>
          <section className="blueprint-aside-note">
            <span className="blueprint-note-index">NOTE / 01</span>
            <p>This read-only presentation record is fictional. It is not retrieved from or written to the Project API.</p>
          </section>
        </aside>
      </div>

      <footer className="blueprint-page-footnote">
        <Link to="/prototype/projects">← Back to project register</Link>
        <span>PROJECT RECORD / SAMPLE DATA</span>
      </footer>
    </div>
  )
}

export { BlueprintShell as BlueprintPrototype }
