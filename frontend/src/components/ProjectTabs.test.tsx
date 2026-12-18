/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import StitchScreen, { DrawingsPreview, ProductionPreview } from './StitchScreen'

vi.mock('../features/identity/IdentityContext', () => ({
  useIdentity: () => ({ user: { permissions: ['drawings.manage'] } }),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const detailTitle = '08 — Project Drawings with Design Approval'

async function openDrawingList() {
  const records = Array.from({ length: 6 }, (_, i) => ({
    id: 'project-' + i, projectNumber: 'KIE-P66-2026-00' + (i + 1),
    brandNameSnapshot: 'Kie', mallNameSnapshot: 'Plaza 66',
    responsibleDesignerName: i === 0 ? 'Noah Lee' : null,
    currentDrawings: i === 0 ? [{ id: 'd1', stage: 'Construction', revisionNumber: '003' }] : [],
    approval: i === 0 ? { drawingRevisionId: 'd2' } : null,
  }))
  const request = vi.fn(async () => Response.json(records))
  vi.stubGlobal('fetch', request)
  render(<MemoryRouter initialEntries={['/drawings']}>
    <Routes>
      <Route path="/drawings" element={<DrawingsPreview />} />
      <Route path="/drawings/new" element={<StitchScreen screen="09-create-drawing" title="Drawing preview" />} />
    </Routes>
  </MemoryRouter>)
  const doc = loadFrame('08a-drawings-register', '08a — Global Drawings Register')
  const list = within(doc.body)
  await list.findByText('Showing 1–5 of 6 projects')
  expect(request.mock.calls[0]).toContain('/api/projects/register')
  return list
}

it('shows five projects per page and resets pagination when searching or filtering', async () => {
  const list = await openDrawingList()
  expect(list.getByText('Showing 1–5 of 6 projects')).toBeTruthy()
  fireEvent.click(list.getByText('Next'))
  expect(list.getByText('Showing 6–6 of 6 projects')).toBeTruthy()
  fireEvent.change(list.getByRole('searchbox'), { target: { value: 'plaza 66' } })
  fireEvent.change(list.getByRole('combobox', { name: 'Designer' }), { target: { value: 'Noah Lee' } })
  expect(list.getByText('KIE-P66-2026-001')).toBeTruthy()
  fireEvent.change(list.getByRole('combobox', { name: 'Drawing Stage' }), { target: { value: 'No revisions' } })
  expect(list.getByText('No projects match your filters.')).toBeTruthy()
  fireEvent.click(list.getByText('Clear all'))
  expect(list.getByText('Showing 1–5 of 6 projects')).toBeTruthy()
})

it('shows the current version and opens the project from any cell', async () => {
  const list = await openDrawingList()
  const cell = list.getByRole('cell', { name: 'Noah Lee' })
  const row = within(cell.closest('tr')!)
  expect(row.getByText('Rev 003')).toBeTruthy()
  expect(row.getByText('Approved')).toBeTruthy()
  fireEvent.click(cell)
  expect(screen.getByTitle(detailTitle).getAttribute('src'))
    .toBe('/stitch/screens/08-project-drawings.html?projectId=project-0')
})

it('opens a pending project without revisions from its project number', async () => {
  const list = await openDrawingList()
  const link = list.getByText('KIE-P66-2026-002')
  const row = within(link.closest('tr')!)
  expect(row.getByText('Pending')).toBeTruthy()
  expect(row.getAllByText('—')).toHaveLength(4)
  fireEvent.click(link)
  expect(screen.getByTitle(detailTitle).getAttribute('src'))
    .toBe('/stitch/screens/08-project-drawings.html?projectId=project-1')
})

it('chooses the project and stage before opening the Stitch revision form', async () => {
  const list = await openDrawingList()
  const dialog = list.getByText('Continue').closest('dialog')!
  dialog.showModal = () => { dialog.open = true }
  fireEvent.click(list.getByRole('button', { name: 'Add Revision' }))
  const form = within(dialog)
  fireEvent.change(form.getByRole('combobox', { name: 'Project' }), { target: { value: 'project-2' } })
  fireEvent.change(form.getByRole('combobox', { name: 'Drawing Stage' }), { target: { value: 'Mall Signed' } })
  fireEvent.click(form.getByText('Continue'))
  expect(screen.getByTitle('Drawing preview').getAttribute('src'))
    .toBe('/stitch/screens/09-create-drawing.html?projectId=project-2&stage=Mall+Signed')
  const doc = loadFrame('09-create-drawing')
  expect(doc.querySelector('footer a')?.getAttribute('href')).toBe('/drawings?projectId=project-2')
})

function loadFrame(name: string, title = 'Drawing preview') {
  const frame = screen.getByTitle(title) as HTMLIFrameElement
  const doc = frame.contentDocument!
  const html = readFileSync(`public/stitch/screens/${name}.html`, 'utf8')
  doc.open()
  const main = html.indexOf('<main')
  doc.write(html.slice(html.indexOf('<body'), html.indexOf('<script', main)) + '</body>')
  doc.close()
  Object.defineProperty(doc, 'fonts', { value: { ready: Promise.resolve() } })
  fireEvent.load(frame)
  return doc
}

it.each([
  ['/production', '10 — Production Register', '10-production-register.html'],
  ['/production/PO-2026-015', '11 — Production Order Detail', '11-production-detail.html?order=PO-2026-015'],
])('opens the original Stitch production screen for %s', (path, title, file) => {
  render(<MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/production" element={<ProductionPreview />} />
      <Route path="/production/:orderId" element={<ProductionPreview />} />
    </Routes>
  </MemoryRouter>)
  expect(screen.getByTitle(title).getAttribute('src')).toBe('/stitch/screens/' + file)
})

it('opens the production detail preview from project tabs and preserves project links', () => {
  render(<MemoryRouter initialEntries={['/production?projectId=p1']}><ProductionPreview /></MemoryRouter>)
  const title = '11 — Production Order Detail'
  expect(screen.getByTitle(title).getAttribute('src')).toBe('/stitch/screens/11-production-detail.html?projectId=p1')
  const doc = loadFrame('11-production-detail', title)
  expect(doc.querySelector('[data-section="Surveys"]')?.getAttribute('href'))
    .toBe('/surveys/work-orders/preview?projectId=p1')
  expect(doc.querySelector('[data-section="Overview"]')?.getAttribute('href')).toBe('/projects/p1')
  expect(doc.querySelector('[data-section="Drawings"]')?.getAttribute('href')).toBe('/drawings?projectId=p1')
  expect(doc.querySelector('main a[href="/production"]')?.getAttribute('target')).toBe('_top')
})

it('preserves project links and revision stages in the Stitch drawing preview', () => {
  render(<MemoryRouter initialEntries={['/drawings?projectId=p1']}>
    <DrawingsPreview />
  </MemoryRouter>)
  expect(screen.getByTitle(detailTitle).getAttribute('src'))
    .toBe('/stitch/screens/08-project-drawings.html?projectId=p1')
  const doc = loadFrame('08-project-drawings', detailTitle)
  expect(doc.querySelector('[data-section="Surveys"]')?.getAttribute('href'))
    .toBe('/surveys/work-orders/preview?projectId=p1')
  expect(doc.querySelector('[data-section="Overview"]')?.getAttribute('href')).toBe('/projects/p1')
  expect(doc.querySelector('[data-section="Production"]')?.getAttribute('href')).toBe('/production?projectId=p1')
  const revisions = doc.querySelectorAll<HTMLAnchorElement>('a[href^="/drawings/new?"]')
  expect(revisions).toHaveLength(4)
  expect(Array.from(revisions, link => new URL(link.href).searchParams.get('projectId'))).toEqual(Array(4).fill('p1'))
  expect(new URL(revisions[1].href).searchParams.get('stage')).toBe('Mall Signed')
})

it('returns to the same project from the Stitch revision preview', () => {
  render(<MemoryRouter initialEntries={['/drawings/new?stage=Mall+Signed&projectId=p1']}>
    <StitchScreen screen="09-create-drawing" title="Drawing preview" />
  </MemoryRouter>)
  expect(screen.getByTitle('Drawing preview').getAttribute('src'))
    .toBe('/stitch/screens/09-create-drawing.html?projectId=p1&stage=Mall+Signed')
  const doc = loadFrame('09-create-drawing')
  expect(doc.querySelector('footer a')?.getAttribute('href')).toBe('/drawings?projectId=p1')
})
