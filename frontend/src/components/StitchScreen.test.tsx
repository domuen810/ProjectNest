/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import StitchScreen from './StitchScreen'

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
    expect(screen.getByRole('note').textContent).toContain('live workspace data')
    expect(screen.getByTitle('Brands Register').getAttribute('src'))
      .toBe('/stitch/screens/13-brands-register.html')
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
      fireEvent.click(within(container).getByRole('button', { name: 'Show preview anyway' }))
      expect(frame.getAttribute('aria-hidden')).toBe('false')
      expect(within(container).queryByRole('alert')).toBeNull()
      unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('passes the requested drawing stage to the revision preview', () => {
    render(
      <MemoryRouter initialEntries={['/drawings/new?stage=Mall%20Signed']}>
        <StitchScreen screen="09-create-drawing" title="Create Drawing Revision" />
      </MemoryRouter>,
    )
    expect(screen.getByTitle('Create Drawing Revision').getAttribute('src'))
      .toBe('/stitch/screens/09-create-drawing.html?stage=Mall+Signed')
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
    const html = readFileSync('public/stitch/screens/08-project-drawings.html', 'utf8')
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
    const html = readFileSync('public/stitch/screens/03-projects-register.html', 'utf8')
    const document = new DOMParser().parseFromString(html, 'text/html')
    const link = Array.from(document.querySelectorAll('a'))
      .find((element) => element.textContent?.includes('+ Create Project'))

    expect(link?.getAttribute('href')).toBe('/projects/new')
    expect(link?.getAttribute('target')).toBe('_top')
  })

  it('links Create Work Order from the survey register to the work order preview', () => {
    const html = readFileSync('public/stitch/screens/06-surveys-register.html', 'utf8')
    const document = new DOMParser().parseFromString(html, 'text/html')
    const link = Array.from(document.querySelectorAll('a'))
      .find((element) => element.textContent?.includes('Create Work Order'))

    expect(link?.getAttribute('href')).toBe('/surveys/work-orders/preview')
    expect(link?.getAttribute('target')).toBe('_top')
  })

  it('links Create Order from the production register to the creation preview', () => {
    const html = readFileSync('public/stitch/screens/10-production-register.html', 'utf8')
    const document = new DOMParser().parseFromString(html, 'text/html')
    const link = Array.from(document.querySelectorAll('a'))
      .find((element) => element.textContent?.includes('+ Create Order'))

    expect(link?.getAttribute('href')).toBe('/production/new')
    expect(link?.getAttribute('target')).toBe('_top')
  })

  it('links the sample production order to its detail preview', () => {
    const html = readFileSync('public/stitch/screens/10-production-register.html', 'utf8')
    const document = new DOMParser().parseFromString(html, 'text/html')
    const link = Array.from(document.querySelectorAll('a'))
      .find((element) => element.textContent?.trim() === 'PO-2026-018')

    expect(link?.getAttribute('href')).toBe('/production/PO-2026-018')
    expect(link?.getAttribute('target')).toBe('_top')
  })

  it('links sample project numbers in the production preview to the project preview', () => {
    const html = readFileSync('public/stitch/screens/10-production-register.html', 'utf8')
    const document = new DOMParser().parseFromString(html, 'text/html')
    const links = Array.from(document.querySelectorAll('a'))
      .filter((element) => /^[A-Z0-9]+-[A-Z0-9]+-\d{4}-\d+$/.test(element.textContent?.trim() ?? ''))

    expect(links).toHaveLength(5)
    expect(links.every((link) => link.getAttribute('href') === '/project')).toBe(true)
    expect(links.every((link) => link.getAttribute('target') === '_top')).toBe(true)
  })
})
