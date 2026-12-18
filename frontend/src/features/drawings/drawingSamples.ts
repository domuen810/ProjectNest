export const stages = ['Initial Design', 'Mall Signed', 'Construction', 'Production Order']

function sample(number: string, brand: string, mall: string, designer: string, approved: boolean, ...revisions: string[]) {
  return { number, brand, mall, designer, approval: approved ? 'Approved' : 'Pending', revisions }
}

export const projects = [
  sample('AF-ODC-2026-041', 'Aster & Finch', 'Ocean Drive', 'Mia Chen', true, '1.2', '1.0', '2.1', '2.1'),
  sample('KIE-P66-2026-038', 'Kiehl’s', 'Plaza 66', 'Noah Lee', true, '1.1', '1.0', '1.3'),
  sample('LOR-P66-2026-035', 'L’Oréal', 'Plaza 66', 'Eva Wu', false, '1.2'),
  sample('YSL-IFS-2026-032', 'YSL', 'Chengdu IFS', 'Mia Chen', true, '1.0', '1.1'),
  sample('LAN-SKP-2026-029', 'Lancôme', 'Beijing SKP', 'Daniel Li', false),
  sample('AF-IFS-2026-028', 'Aster & Finch', 'Chengdu IFS', 'Noah Lee', false, '1.0'),
  sample('LAN-P66-2026-027', 'Lancôme', 'Plaza 66', 'Mia Chen', true, '1.2', '1.0'),
  sample('KIE-ODC-2026-026', 'Kiehl’s', 'Ocean Drive', 'Eva Wu', true, '1.0', '1.1', '1.2'),
  sample('YSL-SKP-2026-025', 'YSL', 'Beijing SKP', 'Daniel Li', true, '1.1', '1.0', '1.0', '1.1'),
  sample('LOR-IFS-2026-024', 'L’Oréal', 'Chengdu IFS', 'Noah Lee', false),
  sample('YSL-ODC-2026-023', 'YSL', 'Ocean Drive', 'Eva Wu', true, '1.1', '1.0'),
  sample('LAN-IFS-2026-022', 'Lancôme', 'Chengdu IFS', 'Mia Chen', false, '1.2'),
  sample('KIE-SKP-2026-021', 'Kiehl’s', 'Beijing SKP', 'Daniel Li', true, '1.0', '1.1', '1.0'),
  sample('LOR-ODC-2026-020', 'L’Oréal', 'Ocean Drive', 'Mia Chen', true, '1.2', '1.0', '1.1', '1.1'),
  sample('AF-P66-2026-019', 'Aster & Finch', 'Plaza 66', 'Eva Wu', false),
  sample('KIE-IFS-2026-018', 'Kiehl’s', 'Chengdu IFS', 'Daniel Li', true, '1.1', '1.1'),
  sample('LAN-ODC-2026-017', 'Lancôme', 'Ocean Drive', 'Noah Lee', true, '1.2', '1.0', '1.0'),
  sample('YSL-P66-2026-016', 'YSL', 'Plaza 66', 'Mia Chen', false, '1.0'),
  sample('AF-SKP-2026-015', 'Aster & Finch', 'Beijing SKP', 'Eva Wu', true, '1.0', '1.0', '1.2', '1.0'),
  sample('LOR-SKP-2026-014', 'L’Oréal', 'Beijing SKP', 'Daniel Li', false, '1.1'),
  sample('AF-ODC-2025-013', 'Aster & Finch', 'Ocean Drive', 'Eva Wu', true, '1.1', '1.0', '1.0', '1.2'),
  sample('LAN-P66-2025-012', 'Lancôme', 'Plaza 66', 'Noah Lee', true, '1.2', '1.1', '1.2'),
  sample('YSL-IFS-2025-011', 'YSL', 'Chengdu IFS', 'Daniel Li', true, '1.0', '1.0', '1.1', '1.1'),
  sample('KIE-P66-2025-010', 'Kiehl’s', 'Plaza 66', 'Mia Chen', true, '1.1', '1.0', '1.1', '1.0'),
]

export function sampleUrl(number: string, stage?: string) {
  const query = new URLSearchParams({ sample: number })
  if (stage) query.set('stage', stage)
  return (stage ? '/drawings/new?' : '/drawings?') + query
}

// Sample project numbers never go to the live project API.
export function bindDrawingSample(doc: Document, project: typeof projects[number]) {
  const { number, designer, approval, revisions } = project
  doc.querySelectorAll('[data-project-number]').forEach(el => { el.textContent = number })
  doc.querySelectorAll('[data-designer]').forEach(el => { el.textContent = designer })
  doc.querySelectorAll('[data-project-status]').forEach(el => {
    el.textContent = revisions[3] ? 'In Production' : revisions.length ? 'In Design' : 'Not Started'
  })
  doc.querySelectorAll<HTMLAnchorElement>('[data-section="Drawings"]').forEach(link => {
    link.href = sampleUrl(number)
  })
  const badge = doc.querySelector('[data-approval]')
  if (!badge) return
  badge.textContent = approval
  if (approval === 'Pending') {
    badge.className = 'px-2.5 py-0.5 rounded-lg text-label-md bg-amber-50 text-amber-800'
    doc.querySelector('[data-approval-details]')?.remove()
  }
  const card = doc.querySelector('[data-current]')!.cloneNode(true) as HTMLElement
  doc.querySelectorAll<HTMLElement>('[data-stage]').forEach(section => {
    const index = Number(section.dataset.stage) - 1
    section.querySelector('a')!.href = sampleUrl(number, stages[index])
    const version = revisions[index]
    const current = section.querySelector('[data-current]')
    const history = section.querySelector('[id^="prev-rev-"]')?.parentElement
    if (!version) {
      if (current) {
        current.textContent = 'No revision recorded'
        history?.remove()
      }
      return
    }
    const display = current ?? card.cloneNode(true) as HTMLElement
    if (!current) section.lastElementChild!.replaceWith(display)
    display.querySelector('[data-revision]')!.textContent = 'Rev ' + version
    if (history) {
      const [major, minor] = version.split('.').map(Number)
      if (minor === 0) history.remove()
      else history.querySelector('[data-revision]')!.textContent = `Rev ${major}.${minor - 1}`
    }
  })
}
