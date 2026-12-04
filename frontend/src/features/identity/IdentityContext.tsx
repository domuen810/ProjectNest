import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { fetchCurrentIdentityUser, getErrorMessage, loginIdentity, logoutIdentity } from '../../lib/api'
import type { IdentityUser } from '../../types'

type IdentityContextValue = {
  user: IdentityUser | null
  isLoading: boolean
  error: string | null
  reload: () => Promise<void>
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

const IdentityContext = createContext<IdentityContextValue | null>(null)

export function IdentityProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<IdentityUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      setUser(await fetchCurrentIdentityUser())
    } catch (loadError) {
      setError(getErrorMessage(loadError))
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null)
    const signedInUser = await loginIdentity(email, password)
    setUser(signedInUser)
  }, [])

  const signOut = useCallback(async () => {
    await logoutIdentity()
    setUser(null)
    setError(null)
  }, [])

  return (
    <IdentityContext.Provider value={{ user, isLoading, error, reload, signIn, signOut }}>
      {children}
    </IdentityContext.Provider>
  )
}

export function useIdentity(): IdentityContextValue {
  const context = useContext(IdentityContext)
  if (!context) {
    throw new Error('useIdentity must be used within IdentityProvider.')
  }
  return context
}
