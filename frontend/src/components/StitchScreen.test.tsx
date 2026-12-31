/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import StitchScreen from '../../test/fixtures/StitchScreen'

describe('StitchScreen', () => {
  it('forwards the overview brand to the project register', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/projects?brand=Aster+%26+Finch']}>
        <StitchScreen screen="03-projects-register" title="Filtered projects" />
      </MemoryRouter>,
    )
    expect(screen.getByTitle('Filtered projects').getAttribute('src'))
      .toBe('/stitch/screens/03-projects-register.html?brand=Aster+%26+Finch')
    unmount()
  })

  it('identifies directory screens as live data', () => {
    render(
      <MemoryRouter><StitchScreen screen="13-brands-register" title="Brands Register" /></MemoryRouter>,
    )
    expect(screen.queryByRole('note')).toBeNull()
    expect(screen.getByTitle('Brands Register').getAttribute('src'))
      .toBe('/stitch/screens/13-brands-register.html')
  })

  it('keeps the embedded screen content and hands navigation and actions to the shared shell', async () => {
    const { unmount } = render(
      <MemoryRouter><StitchScreen screen="13-brands-register" title="Brands workspace" /></MemoryRouter>,
    )
    const frame = screen.getByTitle('Brands workspace') as HTMLIFrameElement
    const doc = frame.contentDocument!
    doc.open()
    doc.write('<body><aside>Old sidebar</aside><div><header>Old account header</header><main>Brands</main></div></body>')
    doc.close()
    Object.defineProperty(doc, 'fonts', { value: { ready: Promise.resolve() } })

    await act(async () => { fireEvent.load(frame) })
    expect(doc.querySelector('aside')?.style.display).toBe('none')
    expect(doc.querySelector('header')?.style.display).toBe('none')
    expect(doc.querySelector('main')?.style.display).toBe('')
    expect(doc.head.querySelector('link')?.getAttribute('href')).toBe('/stitch/workspace-actions.css')
    unmount()
  })

  it('reveals the preview only after its fonts finish loading', async () => {
    let finishFonts: () => void = () => {}
    const fontsReady = new Promise<void>((resolve) => { finishFonts = resolve })
    const { container } = render(
      <MemoryRouter><StitchScreen screen="03-projects-register" title="Projects" /></MemoryRouter>,
    )
    const frame = screen.getByTitle('Projects') as HTMLIFrameElement
    Object.defineProperty(frame.contentDocument, 'fonts', {
      configurable: true,
      value: { ready: fontsReady },
    })

    fireEvent.load(frame)
    expect(frame.getAttribute('aria-hidden')).toBe('true')
    expect(within(container).getByRole('status').textContent).toContain('Loading')

    await act(async () => { finishFonts(); await fontsReady })
    expect(frame.getAttribute('aria-hidden')).toBe('false')
    expect(within(container).queryByRole('status')).toBeNull()
  })

  it('lets users show a preview that is taking too long to load', () => {
    vi.useFakeTimers()
    try {
      const { container, unmount } = render(
        <MemoryRouter><StitchScreen screen="03-projects-register" title="Slow preview" /></MemoryRouter>,
      )
      const frame = within(container).getByTitle('Slow preview')
      act(() => { vi.advanceTimersByTime(5000) })
      expect(within(container).getByRole('alert').textContent).toContain('taking longer')
      fireEvent.click(within(container).getByRole('button', { name: 'Show page anyway' }))
      expect(frame.getAttribute('aria-hidden')).toBe('false')
      expect(within(container).queryByRole('alert')).toBeNull()
      unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('passes the project route ID to the live overview', () => {
    render(
      <MemoryRouter initialEntries={['/projects/project-123']}>
        <Routes>
          <Route path="/projects/:projectId" element={<StitchScreen screen="05-project-overview" title="Project" />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByTitle('Project').getAttribute('src'))
      .toBe('/stitch/screens/05-project-overview.html?projectId=project-123')
  })

  it('links each drawing stage to its corresponding revision preview', () => {
    const html = readFileSync('test/fixtures/stitch/screens/08-project-drawings.html', 'utf8')
    const document = new DOMParser().parseFromString(html, 'text/html')
    const links = Array.from(document.querySelectorAll('a'))
      .filter((element) => element.textContent?.includes('+ Add Revision'))

    expect(links).toHaveLength(4)
    expect(links.map((link) => new URL(link.getAttribute('href')!, 'http://localhost').searchParams.get('stage')))
      .toEqual(['Initial Design', 'Mall Signed', 'Construction', 'Production Order'])
    expect(links.every((link) => link.getAttribute('target') === '_top')).toBe(true)
    expect(links.every((link) => link.classList.contains('hover:bg-[#dc2626]'))).toBe(true)
  })

  it('links Create Project from the register to the top-level creation route', () => {
    const html = readFileSync('test/fixtures/stitch/screens/03-projects-register.html', 'utf8')
    const document = new DOMParser().parseFromString(html, 'text/html')
    const link = Array.from(document.querySelectorAll('a'))
      .find((element) => element.textContent?.includes('+ Create Project'))

    expect(link?.getAttribute('href')).toBe('/projects/new')
    expect(link?.getAttribute('target')).toBe('_top')
  })

  it('provides a dialog trigger rather than navigating to an empty preview', () => {
    const html = readFileSync('test/fixtures/stitch/screens/06-surveys-register.html', 'utf8')
    const document = new DOMParser().parseFromString(html, 'text/html')
    expect(document.getElementById('create-survey')?.getAttribute('aria-haspopup')).toBe('dialog')
    expect(document.querySelector('a[href="/surveys/work-orders/preview"]')).toBeNull()
  })

  it('omits preview copy from the production register while keeping Create Order', () => {
    const { container } = render(<MemoryRouter><StitchScreen screen="10-production-register" title="Production" /></MemoryRouter>)
    expect(within(container).queryByRole('note')).toBeNull()
    const html = readFileSync('test/fixtures/stitch/screens/10-production-register.html', 'utf8')
    const document = new DOMParser().parseFromString(html, 'text/html')
    const main = document.querySelector('main')
    expect(main?.textContent).not.toMatch(/Authorized Scope|Cross-project register|Starts with Project selection/)
    expect(main?.querySelector('a[href="/production/new"]')?.textContent).toContain('Create Order')
  })

  it('links Create Order from the production register to the creation preview', () => {
    const html = readFileSync('test/fixtures/stitch/screens/10-production-register.html', 'utf8')
    const document = new DOMParser().parseFromString(html, 'text/html')
    const link = Array.from(document.querySelectorAll('a'))
      .find((element) => element.textContent?.includes('+ Create Order'))

    expect(link?.getAttribute('href')).toBe('/production/new')
    expect(link?.getAttribute('target')).toBe('_top')
  })

  it('links the sample production order to its detail preview', () => {
    const html = readFileSync('test/fixtures/stitch/screens/10-production-register.html', 'utf8')
    const document = new DOMParser().parseFromString(html, 'text/html')
    const link = Array.from(document.querySelectorAll('a'))
      .find((element) => element.textContent?.trim() === 'PO-2026-018')

    expect(link?.getAttribute('href')).toBe('/production/PO-2026-018')
    expect(link?.getAttribute('target')).toBe('_top')
  })

  it('links sample project numbers in the production preview to the project preview', () => {
    const html = readFileSync('test/fixtures/stitch/screens/10-production-register.html', 'utf8')
    const document = new DOMParser().parseFromString(html, 'text/html')
    const links = Array.from(document.querySelectorAll('a'))
      .filter((element) => /^[A-Z0-9]+-[A-Z0-9]+-\d{4}-\d+$/.test(element.textContent?.trim() ?? ''))

    expect(links).toHaveLength(5)
    expect(links.every((link) => link.getAttribute('href') === '/project')).toBe(true)
    expect(links.every((link) => link.getAttribute('target') === '_top')).toBe(true)
  })
})
