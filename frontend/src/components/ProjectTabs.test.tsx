/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { DrawingsPreview } from './StitchScreen'
import { CreateDrawingRevisionPage } from '../features/drawings/DrawingPages'

vi.mock('../features/identity/IdentityContext', () => ({
  useIdentity: () => ({ user: { permissions: ['drawings.manage'], systemRoleCodes: ['MANAGER'], milestonePermissionCodes: ['design.approval'] } }),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function openDrawingList() {
  const records = Array.from({ length: 26 }, (_, i) => ({
    id: 'project-' + i, projectNumber: 'KIE-P66-2026-' + String(i + 1).padStart(3, '0'),
    status: 0, brandNameSnapshot: 'Kie', mallNameSnapshot: 'Plaza 66',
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
  await list.findByText('Showing 25 of 26')
  expect(request.mock.calls[0]).toContain('/api/projects/register')
  return list
}

it('shows 25 projects per page and resets pagination when searching or filtering', async () => {
  const list = await openDrawingList()
  expect(list.getByRole('columnheader', { name: 'Construction Drawings' })).toBeTruthy()
  expect(list.getByRole('columnheader', { name: 'Production Drawings' })).toBeTruthy()
  expect(list.getByText('Showing 25 of 26')).toBeTruthy()
  const next = list.getByRole('button', { name: 'Next' })
  expect(next.querySelector('.pagination-arrow')?.textContent).toBe('chevron_right')
  fireEvent.click(next)
  expect(list.getByText('Showing 1 of 26')).toBeTruthy()
  fireEvent.change(list.getByRole('searchbox'), { target: { value: 'plaza 66' } })
  fireEvent.change(list.getByRole('combobox', { name: 'Designer' }), { target: { value: 'Noah Lee' } })
  expect(list.getByRole('link', { name: 'KIE-P66-2026-001' })).toBeTruthy()
  fireEvent.change(list.getByRole('combobox', { name: 'Drawing Stage' }), { target: { value: 'No revisions' } })
  expect(list.getByText('No projects match your filters.')).toBeTruthy()
  fireEvent.click(list.getByText('Clear all'))
  expect(list.getByText('Showing 25 of 26')).toBeTruthy()
})

it('shows the current version and opens the project from any cell', async () => {
  const list = await openDrawingList()
  const cell = list.getByRole('cell', { name: 'Noah Lee' })
  const row = within(cell.closest('tr')!)
  expect(row.getByText('Rev 003')).toBeTruthy()
  expect(row.queryByText('Kie · Plaza 66')).toBeNull()
  expect(row.getByText('Approved')).toBeTruthy()
  fireEvent.click(cell)
  expect(await screen.findByRole('heading', { name: 'KIE-P66-2026-001 · Kie – Plaza 66' })).toBeTruthy()
})

it('opens a pending project without revisions from its project number', async () => {
  const list = await openDrawingList()
  const link = list.getByRole('link', { name: 'KIE-P66-2026-002' })
  const row = within(link.closest('tr')!)
  expect(row.getByText('Pending')).toBeTruthy()
  expect(row.getAllByText('—')).toHaveLength(4)
  const actions = row.getByRole('button', { name: 'Actions for KIE-P66-2026-002' })
  fireEvent.mouseEnter(actions)
  const view = list.getByRole('link', { name: 'View Drawings' })
  fireEvent.mouseLeave(actions, { relatedTarget: view })
  expect(actions.getAttribute('aria-expanded')).toBe('true')
  fireEvent.mouseLeave(view, { relatedTarget: row.getByText('Pending') })
  expect(actions.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(actions)
  fireEvent.click(list.getByRole('link', { name: 'View Drawings' }))
  expect(await screen.findByRole('heading', { name: 'KIE-P66-2026-002 · Kie – Plaza 66' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: /^Projects$/ })).toBeTruthy()
  expect(screen.queryByRole('link', { name: /Return to Drawings Register/ })).toBeNull()
  expect(screen.queryByText('Active')).toBeTruthy()
  expect(screen.getAllByText('Awaiting upload')).toHaveLength(4)
  expect(screen.queryByRole('button', { name: 'Approve Design' })).toBeNull()
  expect(screen.getByRole('region', { name: 'Design Approval' }).querySelectorAll('[data-filled="false"]')).toHaveLength(4)
  expect(screen.getByRole('link', { name: 'Production' }).getAttribute('href')).toBe('/production?projectId=project-1')
  expect(screen.getByRole('link', { name: 'Upload Mall Signed' }).getAttribute('href'))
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
  expect(await screen.findByRole('heading', { name: 'Upload Mall Signed' })).toBeTruthy()
  expect(screen.queryByRole('combobox', { name: 'Change Reason' })).toBeNull()
  expect(screen.getByRole('link', { name: 'Cancel' }).getAttribute('href')).toBe('/drawings?projectId=project-2')
})

it('uploads a first Production Order version with PDF and DWG and no change details', async () => {
  const request = vi.fn(async (url: string, options?: RequestInit) => {
    if (url.endsWith('/antiforgery')) return Response.json({ requestToken: 'token' })
    if (options?.method === 'POST') {
      return Response.json({ id: 'p1-first', projectId: 'p1', projectNumber: 'AF-ODC-2026-003',
        stage: 'ProductionOrder', revisionNumber: '001', isCurrent: true, files: [] })
    }
    return Response.json([{ id: 'p1', projectNumber: 'AF-ODC-2026-003', status: 0, currentDrawings: [] }])
  })
  vi.stubGlobal('fetch', request)
  render(<MemoryRouter initialEntries={['/drawings/new?projectId=p1&stage=ProductionOrder']}><CreateDrawingRevisionPage /></MemoryRouter>)
  expect(await screen.findByText('Attach both a PDF and a DWG file.')).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Upload Production Drawings' })).toBeTruthy()
  const input = screen.getByLabelText('Choose Files')
  const save = screen.getByRole('button', { name: 'Upload' }) as HTMLButtonElement
  fireEvent.change(input, { target: { files: [new File(['PDF'], 'production.pdf')] } })
  expect(save.disabled).toBe(true)
  fireEvent.change(input, { target: { files: [new File(['DWG'], 'production.DWG')] } })
  expect(save.disabled).toBe(false)
  fireEvent.click(save)
  await vi.waitFor(() => {
    const body = request.mock.calls.find(([url, options]) => url === '/api/drawings' && options?.method === 'POST')?.[1]?.body
    expect(body).toBeInstanceOf(FormData)
    expect((body as FormData).get('firstVersion')).toBe('true')
    expect((body as FormData).get('changeScope')).toBe('FullSet')
    expect((body as FormData).get('changeReason')).toBe('Other')
    expect((body as FormData).getAll('files')).toHaveLength(2)
  })
})

it('shows the current initial design as pending while retaining the previous approval and files', async () => {
  const project = { id: 'p1', projectNumber: 'AF-ODC-2026-003', status: 0, currentDrawings: [] }
  const priorApproval = {
    drawingRevisionId: 'prior', revisionNumber: '001', approvedBy: 'Avery North', approvedAt: '2026-12-20T07:00:00Z',
  }
  const initialApproval = { ...priorApproval, drawingRevisionId: 'latest', revisionNumber: '002' }
  const details = { projectId: 'p1', projectNumber: project.projectNumber, stage: 'InitialDesign',
    createdByName: 'Rowan Blake', createdAt: '2026-12-20T07:00:00Z', changeReason: 'ClientChange', changeScope: 'FullSet' }
  const currentApprovals = [priorApproval, initialApproval]
  const pdf = { id: 'pdf', fileName: 'design.pdf', fileSize: 1024, role: 'Drawing', contentType: 'application/pdf' }
  const request = vi.fn(async (url: string, options?: RequestInit) => {
    if (url.startsWith('/api/projects/register')) return Response.json([project])
    if (url.endsWith('/antiforgery')) return Response.json({ requestToken: 'token' })
    if (url.endsWith('/design-approval')) {
      if (options?.method === 'POST') {
        expect(JSON.parse(String(options.body))).toEqual({
          revisionId: 'latest', drawingRevisionIds: ['latest', 'mall', 'construction', 'production'],
        })
        currentApprovals[1] = { ...initialApproval, approvedAt: '2026-12-20T09:00:00Z' }
        return Response.json({ id: 'p1' })
      }
      return Response.json(currentApprovals)
    }
    return Response.json([
      { ...details, id: 'latest', revisionNumber: '002', isCurrent: true, files: [pdf] },
      { ...details, id: 'prior', revisionNumber: '001', isCurrent: false, files: [] },
      { ...details, id: 'mall', stage: 'MallSigned', revisionNumber: '001', isCurrent: true, files: [{ ...pdf, fileName: 'mall.pdf' }] },
      { ...details, id: 'construction', stage: 'Construction', revisionNumber: '001', isCurrent: true, files: [{ ...pdf, fileName: 'construction.pdf' }] },
      { ...details, id: 'production', stage: 'ProductionOrder', revisionNumber: '001', createdAt: '2026-12-20T08:00:00Z', isCurrent: true, files: [
        { ...pdf, fileName: 'production.pdf' }, { ...pdf, id: 'dwg', fileName: 'production.dwg' },
      ] },
    ])
  })
  vi.stubGlobal('fetch', request)
  render(<MemoryRouter initialEntries={['/drawings?projectId=p1']}><DrawingsPreview /></MemoryRouter>)
  const approvalRegion = await screen.findByRole('region', { name: 'Design Approval' })
  const approval = within(approvalRegion)
  expect(approval.getByText('Version 002')).toBeTruthy()
  expect(approval.queryByText('Approved')).toBeNull()
  expect(approval.getAllByRole('term')).toHaveLength(4)
  expect(approvalRegion.querySelectorAll('[data-filled="true"]')).toHaveLength(4)
  expect(approval.getByText('production.dwg')).toBeTruthy()
  const history = screen.getByText('Previous Versions').closest('details')!
  expect(history.open).toBe(false)
  expect(within(history).getByText(/Avery North/)).toBeTruthy()
  const current = within(screen.getByRole('region', { name: 'Initial Design' }))
  expect(current.getByText('Current').classList.contains('workflow-badge--success')).toBe(true)
  expect(current.getByRole('link', { name: 'Add Initial Design Revision' })).toBeTruthy()
  const preview = screen.getByRole('link', { name: 'Preview design.pdf' })
  expect(preview.getAttribute('href')).toBe('/api/drawings/latest/files/pdf/preview')
  expect(preview.textContent).toBe('design.pdf')
  expect(preview.closest('.drawing-file-details')?.textContent).toContain('Drawing · 1 KB')
  expect(screen.getByRole('link', { name: 'Download design.pdf' }).querySelector('.material-symbols-outlined')?.textContent).toBe('download')
  fireEvent.click(approval.getByRole('button', { name: 'Approve Design' }))
  expect((await screen.findByText('Approved')).classList.contains('workflow-badge--success')).toBe(true)
  expect(screen.queryByRole('button', { name: 'Approve Design' })).toBeNull()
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
