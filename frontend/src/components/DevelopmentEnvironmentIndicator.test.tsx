import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import DevelopmentEnvironmentIndicator from './DevelopmentEnvironmentIndicator'

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('DevelopmentEnvironmentIndicator', () => {
  it('defaults to the native indicator in development', () => {
    vi.stubEnv('DEV', true)
    vi.stubEnv('VITE_RUNTIME_ENV', undefined)
    render(<DevelopmentEnvironmentIndicator />)
    expect(screen.getByText('NATIVE').className).toContain('--native')
  })

  it('shows the docker indicator when configured in development', () => {
    vi.stubEnv('DEV', true)
    vi.stubEnv('VITE_RUNTIME_ENV', 'docker')
    render(<DevelopmentEnvironmentIndicator />)
    expect(screen.getByText('DOCKER').className).toContain('--docker')
  })

  it('is hidden in production even when configured for Docker', () => {
    vi.stubEnv('DEV', false)
    vi.stubEnv('VITE_RUNTIME_ENV', 'docker')
    const { container } = render(<DevelopmentEnvironmentIndicator />)
    expect(container.firstChild).toBeNull()
  })

  it('reports an invalid runtime environment instead of mislabeling it', () => {
    vi.stubEnv('DEV', true)
    vi.stubEnv('VITE_RUNTIME_ENV', 'invalid')
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { container } = render(<DevelopmentEnvironmentIndicator />)
    expect(container.firstChild).toBeNull()
    expect(error).toHaveBeenCalledOnce()
  })
})
