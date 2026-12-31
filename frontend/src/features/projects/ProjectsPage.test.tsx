import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import type { Project, Store } from '../../types'
import ProjectsPage from './ProjectsPage'

const mocks = vi.hoisted(() => ({
  fetchProjects: vi.fn(),
  fetchStores: vi.fn(),
  getErrorMessage: (error: unknown) => error instanceof Error ? error.message : 'Unexpected error',
}))

vi.mock('../../lib/api', () => mocks)
vi.mock('../identity/IdentityContext', () => ({ useIdentity: () => ({ user: { permissions: [] } }) }))

const projects: Project[] = [
  {
    id: 'project-1',
    projectNumber: 'LB-CM-2026-001',
    storeId: 'store-1',
    projectNature: 0,
    projectCategory: 0,
    openingDate: '2026-06-15',
    brandNameSnapshot: 'Lumen Beauty',
    mallNameSnapshot: 'Central Mall',
    brandPaymentPercentage: 60,
    mallPaymentPercentage: 40,
    status: 0,
    responsibleDesignerId: 'designer-1', responsibleDesignerName: 'Sam Lee', productionStatus: 'Completed',
    createdAt: '2026-01-12T10:00:00Z',
  },
  {
    id: 'project-2',
    projectNumber: 'LB-CM-2026-002',
    storeId: 'store-1',
    projectNature: 1,
    projectCategory: 1,
    openingDate: '2026-08-20',
    brandNameSnapshot: 'Lumen Beauty',
    mallNameSnapshot: 'Central Mall',
    brandPaymentPercentage: 50,
    mallPaymentPercentage: 50,
    status: 2,
  },
]

const stores: Store[] = [
  {
    id: 'store-1',
    brandId: 'brand-1',
    brandName: 'Lumen Beauty',
    mallId: 'mall-1',
    mallName: 'Central Mall',
    storeCode: 'LUM-01',
    shopNumber: '02-101',
    storeType: 0,
    status: 1,
  },
]

beforeEach(() => {
  mocks.fetchProjects.mockResolvedValue(projects)
  mocks.fetchStores.mockResolvedValue(stores)
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

describe('ProjectsPage', () => {
  it('shows workspace project data instead of static sample rows', async () => {
    render(<MemoryRouter><ProjectsPage /></MemoryRouter>)

    const row = await screen.findByRole('row', { name: /LB-CM-2026-001/ })
    expect(row.textContent).toContain('Lumen Beauty')
    expect(row.textContent).toContain('Central Mall')
    expect(row.textContent).toContain('Sam Lee')
    expect(row.textContent).toContain('Completed')
    expect(screen.getAllByRole('columnheader').map(cell => cell.textContent)).toEqual([
      'Proj. No. ↑', 'Status', 'Store', 'Category', 'Counter Type', 'Opening', 'Designer', 'Prod. Status', 'Created', 'Actions',
    ])
    expect(row.textContent).toContain('Active')
    expect(screen.getByRole('heading', { name: 'Projects' })).toBeTruthy()
    expect(screen.getByRole('status', { name: 'Projects count' }).textContent).toBe('2')
    expect(within(screen.getByRole('table')).queryByText('[Store A]')).toBeNull()
    expect(screen.queryByText(/Illustrative Placeholder Data/)).toBeNull()
    expect(screen.getByText('Showing 2 of 2')).toBeTruthy()
  })

  it('shows an honest empty state when the workspace has no projects', async () => {
    mocks.fetchProjects.mockResolvedValue([])
    render(<MemoryRouter><ProjectsPage /></MemoryRouter>)

    expect(await screen.findByText('No Projects recorded')).toBeTruthy()
    expect(screen.queryByText('LB-CM-2026-001')).toBeNull()
  })
})
