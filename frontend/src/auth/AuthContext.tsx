import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, onUnauthorized } from '../lib/api'
import type { Role, SessionInfo } from '../lib/types'

interface AuthState {
  session: SessionInfo | null
  loading: boolean
  /** Set when the server ended the session (idle/absolute expiry or revocation). */
  endedReason: 'expired' | 'signed_out' | null
  login: (portal: Role, email: string, password: string) => Promise<SessionInfo>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [endedReason, setEndedReason] = useState<AuthState['endedReason']>(null)

  const refresh = useCallback(async () => {
    try {
      setSession(await api.get<SessionInfo>('/auth/session'))
    } catch {
      setSession(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(
    () =>
      onUnauthorized((code) => {
        setSession((current) => {
          if (current) setEndedReason(code === 'session_expired' ? 'expired' : 'signed_out')
          return null
        })
      }),
    [],
  )

  const login = useCallback(async (portal: Role, email: string, password: string) => {
    const path = portal === 'admin' ? '/auth/admin/login' : '/auth/login'
    const info = await api.post<SessionInfo>(path, { email, password })
    setEndedReason(null)
    setSession(info)
    return info
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } finally {
      setEndedReason(null)
      setSession(null)
    }
  }, [])

  const value = useMemo(
    () => ({ session, loading, endedReason, login, logout, refresh }),
    [session, loading, endedReason, login, logout, refresh],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
