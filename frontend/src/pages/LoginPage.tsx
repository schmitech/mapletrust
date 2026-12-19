import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { DemoBadge, Logo } from '../components/Logo'
import { Alert, Button, Field, Input } from '../components/ui'
import { ApiError, errorMessage } from '../lib/api'
import type { Role } from '../lib/types'

export default function LoginPage({ portal }: { portal: Role }) {
  const { session, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const state = (location.state ?? {}) as { from?: string; reason?: string | null; signedOut?: boolean }
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  const home = portal === 'admin' ? '/admin' : '/app'
  if (session?.user.role === portal) return <Navigate to={home} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const fe: Record<string, string> = {}
    if (!email.trim()) fe.email = 'Enter your email address.'
    if (!password) fe.password = 'Enter your password.'
    setFieldErrors(fe)
    if (Object.keys(fe).length) return
    setSubmitting(true)
    setError(null)
    try {
      await login(portal, email.trim(), password)
      const from = state.from && state.from.startsWith(home) ? state.from : home
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError && err.status === 429 ? 'Too many sign-in attempts. Please wait a minute and try again.' : errorMessage(err))
      setPassword('')
    } finally {
      setSubmitting(false)
    }
  }

  const isAdmin = portal === 'admin'
  return (
    <div className="grid min-h-[calc(100vh-200px)] lg:grid-cols-2">
      <div className={`hidden flex-col justify-between p-12 text-white lg:flex ${isAdmin ? 'bg-slate-900' : 'bg-navy-900'}`}>
        <Logo tone="light" />
        <div className="max-w-md space-y-4">
          <h1 className="text-3xl font-semibold leading-tight">{isAdmin ? 'MapleTrust staff administration' : 'Online banking, built on trust.'}</h1>
          <p className="text-[15px] leading-relaxed text-slate-300">
            {isAdmin
              ? 'Authorized personnel only. All administrative activity is recorded in the audit log.'
              : 'Check balances, move money between your accounts, pay bills and download statements — securely, any time.'}
          </p>
          <ul className="space-y-2 pt-2 text-sm text-slate-300">
            <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-400" /> Sessions end automatically after inactivity</li>
            <li className="flex items-center gap-2"><Lock className="h-4 w-4 text-emerald-400" /> Repeated failed sign-ins temporarily lock access</li>
          </ul>
        </div>
        <p className="text-[12.5px] text-slate-400">Demonstration environment. All data is synthetic.</p>
      </div>
      <div className="flex items-center justify-center bg-canvas px-6 py-16">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center justify-between lg:hidden"><Logo /><DemoBadge /></div>
          <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-xl font-semibold text-slate-900">{isAdmin ? 'Staff sign-in' : 'Sign in to online banking'}</h2>
            <p className="mt-1 text-sm text-slate-500">{isAdmin ? 'Use your administrator credentials.' : 'Use the email address registered with MapleTrust.'}</p>
            <div className="mt-5 space-y-3">
              {state.reason === 'expired' && <Alert tone="warning" title="Your session has expired">For your security, you were signed out after a period of inactivity.</Alert>}
              {state.signedOut && <Alert tone="success">You have signed out securely.</Alert>}
              {error && <Alert tone="error">{error}</Alert>}
            </div>
            <form className="mt-5 space-y-4" onSubmit={submit} noValidate>
              <Field label="Email address" htmlFor="email" error={fieldErrors.email}>
                <Input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} invalid={!!fieldErrors.email} maxLength={254} />
              </Field>
              <Field label="Password" htmlFor="password" error={fieldErrors.password}>
                <div className="relative">
                  <Input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} invalid={!!fieldErrors.password} className="pr-10" maxLength={128} />
                  <button type="button" onClick={() => setShow(!show)} className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-700" aria-label={show ? 'Hide password' : 'Show password'}>
                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>
              <Button type="submit" className="w-full" loading={submitting}>Sign in</Button>
            </form>
            <p className="mt-6 border-t border-slate-100 pt-4 text-center text-[13px] text-slate-500">
              {isAdmin ? (
                <>Customer? <Link to="/login" className="font-medium text-navy-700 hover:underline">Sign in to online banking</Link></>
              ) : (
                <>Need help signing in? <Link to="/contact" className="font-medium text-navy-700 hover:underline">Contact us</Link></>
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
