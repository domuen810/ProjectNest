import './DevelopmentEnvironmentIndicator.css'

export default function DevelopmentEnvironmentIndicator() {
  if (!import.meta.env.DEV) return null

  const environment = import.meta.env.VITE_RUNTIME_ENV ?? 'native'
  if (environment !== 'native' && environment !== 'docker') {
    console.error(`Invalid VITE_RUNTIME_ENV: ${environment}. Expected "native" or "docker".`)
    return null
  }

  return (
    <span className={`development-environment-indicator development-environment-indicator--${environment}`}>
      {environment.toUpperCase()}
    </span>
  )
}
