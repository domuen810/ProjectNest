/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { DrawingsPreview } from './StitchScreen'
import { CreateDrawingRevisionPage } from '../features/drawings/DrawingPages'

vi.mock('../features/identity/IdentityContext', () => ({
  useIdentity: () => ({ user: { permissions: ['drawings.manage'], systemRoleCodes: ['MANAGER'], milestonePermissionCodes: [] } }),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function openDrawingList() {
  const records = Array.from({ length: 6 }, (_, i) => ({
    id: 'project-' + i, projectNumber: 'KIE-P66-2026-00' + (i + 1),
    brandNameSnapshot: 'Kie', mallNameSnapshot: 'Plaza 66',
    responsibleDesignerName: i === 0 ? 'Noah Lee' : null,
    currentDrawings: i === 0 ? [{ id: 'd1', stage: 'Construction', revisionNumber: '003' }] : [],
    approval: i === 0 ? { drawingRevisionId: 'd2' } : null,
  }))
  const request = vi.fn(async (url: string) => {
    const path = new URL(url, window.location.origin)
    if (path.pathname === '/api/projects/register') {
      const id = path.searchParams.get('projectId')
      return Response.json(id ? records.filter(project => project.id === id) : records)
    }
    return Response.json([])
  })
  vi.stubGlobal('fetch', request)
  render(<MemoryRouter initialEntries={['/drawings']}>
    <Routes>
      <Route path="/drawings" element={<DrawingsPreview />} />
      <Route path="/drawings/new" element={<CreateDrawingRevisionPage />} />
    </Routes>
  </MemoryRouter>)
  const doc = loadFrame('08a-drawings-register', '08a — Global Drawings Register')
  const list = within(doc.body)
  await list.findByText('Showing 5 of 6')
  expect(request.mock.calls[0]).toContain('/api/projects/register')
  return list
}

it('shows five projects per page and resets pagination when searching or filtering', async () => {
  const list = await openDrawingList()
  expect(list.getByText('Showing 5 of 6')).toBeTruthy()
  const next = list.getByRole('button', { name: 'Next' })
  expect(next.querySelector('.pagination-arrow')?.textContent).toBe('chevron_right')
  fireEvent.click(next)
  expect(list.getByText('Showing 1 of 6')).toBeTruthy()
  fireEvent.change(list.getByRole('searchbox'), { target: { value: 'plaza 66' } })
  fireEvent.change(list.getByRole('combobox', { name: 'Designer' }), { target: { value: 'Noah Lee' } })
  expect(list.getByText('KIE-P66-2026-001')).toBeTruthy()
  fireEvent.change(list.getByRole('combobox', { name: 'Drawing Stage' }), { target: { value: 'No revisions' } })
  expect(list.getByText('No projects match your filters.')).toBeTruthy()
  fireEvent.click(list.getByText('Clear all'))
  expect(list.getByText('Showing 5 of 6')).toBeTruthy()
})

it('shows the current version and opens the project from any cell', async () => {
  const list = await openDrawingList()
  const cell = list.getByRole('cell', { name: 'Noah Lee' })
  const row = within(cell.closest('tr')!)
  expect(row.getByText('Rev 003')).toBeTruthy()
  expect(row.getByText('Approved')).toBeTruthy()
  fireEvent.click(cell)
  expect(await screen.findByRole('heading', { name: 'KIE-P66-2026-001' })).toBeTruthy()
})

it('opens a pending project without revisions from its project number', async () => {
  const list = await openDrawingList()
  const link = list.getByText('KIE-P66-2026-002')
  const row = within(link.closest('tr')!)
  expect(row.getByText('Pending')).toBeTruthy()
  expect(row.getAllByText('—')).toHaveLength(4)
  fireEvent.click(link)
  expect(await screen.findByRole('heading', { name: 'KIE-P66-2026-002' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: /^Projects$/ })).toBeNull()
  expect(screen.queryByRole('link', { name: /Return to Drawings Register/ })).toBeNull()
  expect(screen.getByText('Pending')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Approve Design' })).toBeNull()
  expect(screen.getByRole('link', { name: 'Production' }).getAttribute('href')).toBe('/production?projectId=project-1')
  expect(screen.getByRole('link', { name: 'Add Mall Signed Revision' }).getAttribute('href'))
    .toBe('/drawings/new?projectId=project-1&stage=MallSigned')
})

it('chooses the project and stage before opening the revision form', async () => {
  const list = await openDrawingList()
  const dialog = list.getByText('Continue').closest('dialog')!
  dialog.showModal = () => { dialog.open = true }
  fireEvent.click(list.getByRole('button', { name: 'Create Project Drawing' }))
  const form = within(dialog)
  fireEvent.change(form.getByRole('combobox', { name: 'Project' }), { target: { value: 'project-2' } })
  fireEvent.change(form.getByRole('combobox', { name: 'Drawing Stage' }), { target: { value: 'Mall Signed' } })
  fireEvent.click(form.getByText('Continue'))
  expect(await screen.findByRole('heading', { name: 'Create Drawing Revision' })).toBeTruthy()
  expect((screen.getByRole('combobox', { name: 'Stage' }) as HTMLSelectElement).value).toBe('MallSigned')
  expect(screen.getAllByRole('link', { name: 'Cancel' })[0].getAttribute('href')).toBe('/drawings?projectId=project-2')
})

it('requires a PDF and DWG when creating a Production Order drawing revision', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json([{ id: 'p1', projectNumber: 'AF-ODC-2026-003',
    status: 0, currentDrawings: [] }])))
  render(<MemoryRouter initialEntries={['/drawings/new?projectId=p1&stage=ProductionOrder']}><CreateDrawingRevisionPage /></MemoryRouter>)
  expect(await screen.findByText('Attach both a PDF and a DWG file.')).toBeTruthy()
  const input = screen.getByLabelText('Add File')
  const save = screen.getByRole('button', { name: 'Save Revision' }) as HTMLButtonElement
  fireEvent.change(input, { target: { files: [new File(['PDF'], 'production.pdf')] } })
  expect(save.disabled).toBe(true)
  fireEvent.change(input, { target: { files: [new File(['DWG'], 'production.DWG')] } })
  expect(save.disabled).toBe(false)
})

it('shows the current initial design as pending while retaining the previous approval and files', async () => {
  const project = { id: 'p1', projectNumber: 'AF-ODC-2026-003', status: 0, currentDrawings: [] }
  const priorApproval = {
    drawingRevisionId: 'prior', revisionNumber: '001', approvedBy: 'Avery North', approvedAt: '2026-12-20T07:00:00Z',
  }
  const details = { projectId: 'p1', projectNumber: project.projectNumber, stage: 'InitialDesign',
    createdByName: 'Rowan Blake', createdAt: '2026-12-20T07:00:00Z', changeReason: 'ClientChange', changeScope: 'FullSet' }
  const request = vi.fn(async (url: string) => {
    if (url.startsWith('/api/projects/register')) return Response.json([project])
    if (url.endsWith('/design-approval')) return Response.json([priorApproval])
    return Response.json([
      { ...details, id: 'latest', revisionNumber: '002', isCurrent: true, files: [
        { id: 'pdf', fileName: 'design.pdf', fileSize: 1024, role: 'Drawing', contentType: 'application/pdf' },
      ] },
      { ...details, id: 'prior', revisionNumber: '001', isCurrent: false, files: [] },
    ])
  })
  vi.stubGlobal('fetch', request)
  render(<MemoryRouter initialEntries={['/drawings?projectId=p1']}><DrawingsPreview /></MemoryRouter>)
  expect(await screen.findByText('Initial Design 002 is awaiting approval.')).toBeTruthy()
  expect(screen.getByText('Pending')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Approve Design' })).toBeNull()
  expect(within(screen.getByRole('heading', { name: 'Revision 001' }).closest('article')!)
    .getByText(/Avery North/)).toBeTruthy()
  const preview = screen.getByRole('link', { name: 'Preview design.pdf' })
  expect(preview.getAttribute('href')).toBe('/api/drawings/latest/files/pdf/preview')
  expect(preview.textContent).toBe('design.pdf')
  expect(preview.closest('.drawing-file-details')?.textContent).toContain('Drawing · 1 KB')
  expect(screen.getByRole('link', { name: 'Download design.pdf' }).querySelector('.material-symbols-outlined')?.textContent).toBe('download')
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
