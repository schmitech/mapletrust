import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { PageLoader } from '../components/ui'
import type { Role } from '../lib/types'
import { useAuth } from './AuthContext'

/** Client-side route guard. Authorization is enforced server-side; this only routes the UI. */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { session, loading, endedReason } = useAuth()
  const location = useLocation()
  if (loading) return <PageLoader label="Checking your session…" />
  if (!session) {
    const to = role === 'admin' ? '/admin/login' : '/login'
    return <Navigate to={to} replace state={{ from: location.pathname, reason: endedReason }} />
  }
  if (session.user.role !== role) return <Navigate to={session.user.role === 'admin' ? '/admin' : '/app'} replace />
  return <>{children}</>
}
