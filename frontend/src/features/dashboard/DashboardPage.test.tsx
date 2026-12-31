import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import DashboardPage from './DashboardPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('shows the portfolio treemap and counts projects separately from production orders', async () => {
  const data: Record<string, unknown> = {
    'projects/register': ['a', 'b', 'c'].map((id, index) => ({
      id, status: 0, brandNameSnapshot: index ? 'A & B' : 'Central',
    })),
    'project-reference/brands': [{ name: 'Empty' }],
    drawings: [{ projectId: 'a', stage: 'InitialDesign' }],
    surveys: { workOrders: [] },
    'production/orders': [1, 2].map(() => ({ projectId: 'b', status: 'InProduction' })),
  }
  vi.stubGlobal('fetch', async (url: string) => Response.json(data[url.slice(5)]))
  render(<MemoryRouter><DashboardPage /></MemoryRouter>)
  const brands = within(await screen.findByRole('region', { name: 'Projects by brand' }))
  const tile = brands.getByTitle('A & B · 2 projects')
  expect(tile.getAttribute('href')).toBe('/projects?brand=A+%26+B')
  expect(tile.classList.contains('brand-tile')).toBe(true)
  expect(brands.getByText('Empty').closest('.brand-zero-grid')).toBeTruthy()
  expect(screen.getByText('In Design').querySelector('strong')?.textContent).toBe('1')
  expect(screen.getByText('In Production').querySelector('strong')?.textContent).toBe('1')
  expect(screen.getByText('Production Orders').parentElement?.textContent).toContain('In Progress2')
  expect(screen.queryByText('Definition pending')).toBeNull()
})
