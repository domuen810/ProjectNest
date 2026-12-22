import PageHeading from '../../components/PageHeading'

type PreviewKey =
  | 'surveys'
  | 'drawings'
  | 'production'
  | 'contacts'
  | 'organization'
  | 'future'

type PreviewDefinition = {
  section: string
  title: string
  scope: 'MVP preview' | 'Later phase'
  workflow: string[]
  records: { title: string; description: string }[]
  reference?: string[]
}

const previews: Record<PreviewKey, PreviewDefinition> = {
  surveys: {
    section: 'Project workflow / Site surveys',
    title: 'Site surveys',
    scope: 'MVP preview',
    workflow: [
      'Create a survey work order for a Project',
      'Plan one or more site visits',
      'Record survey personnel by name and phone',
      'Retain visit findings, source files and reports',
    ],
    records: [
      { title: 'Survey work order', description: 'Belongs to one Project; includes a survey type, lifecycle status, planned date and optional final report.' },
      { title: 'Survey visit', description: 'A work order may include multiple visits. Each visit can retain personnel, findings and multiple linked files.' },
      { title: 'Survey documents', description: 'Keep source materials and signed reports associated with the relevant visit or work order.' },
    ],
    reference: ['Initial survey', 'Re-measurement', 'Follow-up survey', 'Planned', 'In progress', 'Completed', 'Cancelled'],
  },
  drawings: {
    section: 'Project workflow / Drawing management',
    title: 'Drawing revisions',
    scope: 'MVP preview',
    workflow: [
      'Create a new revision for each formal submission',
      'Record the change reason, summary, request and affected pages or areas',
      'Attach at least one StoredFile; PDF and CAD files may be grouped on a revision',
      'Identify the current revision, especially the production drawing',
    ],
    records: [
      { title: 'Stage-scoped revisions', description: 'Initial design, Mall signed, construction and production/order drawing revisions stay under the Project.' },
      { title: 'Change traceability', description: 'Previous revisions are retained; updates do not overwrite the drawing history.' },
      { title: 'Production reference', description: 'Production orders refer to the relevant drawing revision; the current production drawing must be unambiguous.' },
    ],
    reference: ['Initial design', 'Mall signed', 'Construction', 'Production / order', 'Full set', 'Partial change'],
  },
  production: {
    section: 'Project workflow / Production',
    title: 'Production visibility',
    scope: 'MVP preview',
    workflow: [
      'Create one or more manually numbered orders under a Project',
      'Reference the initial and current production drawing revisions',
      'Track each Workshop independently; different Workshops can overlap',
      'Retain status-change history and rework records separately',
    ],
    records: [
      { title: 'Production order', description: 'Has a manually entered order number unique within its Project, a scope, drawing references and its own lifecycle.' },
      { title: 'Workshop progress', description: 'At most one progress record per order and Workshop; status is Not started, In progress, Completed or Blocked.' },
      { title: 'Operational history', description: 'Progress changes and rework are separate histories; no percentage-complete workflow is defined.' },
    ],
    reference: [
      'Order: Planned',
      'Order: In production',
      'Order: Completed',
      'Order: Cancelled',
      'Progress: Not started',
      'Progress: In progress',
      'Progress: Completed',
      'Progress: Blocked',
      'Carpentry',
      'Painting',
      'Glass',
      'Metal',
      'Electrical',
      'Pre-assembly',
      'Packing & Shipping',
    ],
  },
  contacts: {
    section: 'Work management / Contacts',
    title: 'Saved contacts',
    scope: 'MVP preview',
    workflow: [
      'Maintain reusable contact details',
      'Associate each contact with either a Brand or a Mall',
      'Copy selected contact details to the Project as a historical snapshot',
    ],
    records: [
      { title: 'Saved contact', description: 'Name, position, phone and email; exactly one organisation relationship is expected.' },
      { title: 'Project contact snapshot', description: 'The Project retains the selected details so later directory edits do not rewrite history.' },
    ],
  },
  organization: {
    section: 'Administration / Identity',
    title: 'Users & access',
    scope: 'MVP preview',
    workflow: [
      'Authenticate internal users',
      'Assign one required JobPosition to each User',
      'Assign one or more predefined SystemRoles for authorization',
      'Deactivate users without deleting historical references',
    ],
    records: [
      { title: 'Job position', description: 'Business position information; it does not grant system permissions.' },
      { title: 'System role', description: 'Predefined RBAC catalog. Users can hold multiple roles; users cannot create new roles.' },
      { title: 'User account', description: 'An inactive user remains available for historical project and operational records.' },
    ],
  },
  future: {
    section: 'Roadmap / Later phases',
    title: 'Beyond the MVP',
    scope: 'Later phase',
    workflow: [
      'Site construction and installation management',
      'Logistics, dispatch and delivery coordination',
      'Final inspection, rectification and acceptance',
      'Warranty and maintenance',
    ],
    records: [
      { title: 'Quality & inspection', description: 'Production, pre-assembly, installation and pre-opening inspection are later-phase work, not part of the current MVP.' },
      { title: 'Logistics & site delivery', description: 'Procurement, shipment, site preparation and installation workflows are outside the initial scope.' },
      { title: 'Warranty & maintenance', description: 'Post-opening service records are future scope.' },
    ],
  },
}

export default function ModulePreviewPage({ module }: { module: PreviewKey }) {
  const preview = previews[module]
  const isFuture = preview.scope === 'Later phase'

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow={preview.section}
        title={preview.title}
        actions={
          <span className={`module-badge ${isFuture ? 'badge-future' : 'badge-preview'}`}>
            {preview.scope}
          </span>
        }
      />

      <section className="panel preview-workflow">
        <div className="panel-heading">
          <div><p className="eyebrow">Documented flow</p><h2>How this work fits</h2></div>
        </div>
        <ol className="workflow-steps">
          {preview.workflow.map((step, index) => (
            <li key={step}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <p>{step}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="preview-grid">
        {preview.records.map((record, index) => (
          <article className="panel preview-card" key={record.title}>
            <span className="preview-card-index">{String(index + 1).padStart(2, '0')}</span>
            <h2>{record.title}</h2>
            <p>{record.description}</p>
          </article>
        ))}
      </div>

      {preview.reference && (
        <section className="panel reference-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">Reference values</p><h2>Confirmed vocabulary</h2></div>
          </div>
          <div className="reference-chips">
            {preview.reference.map((item) => <span className="reference-chip" key={item}>{item}</span>)}
          </div>
        </section>
      )}
    </div>
  )
}
