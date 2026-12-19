import { LockKeyhole } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { HttpError, api } from '../api'
import { Logo } from './Logo'

export function Login({ onSuccess, notice }: { onSuccess: () => void; notice?: string }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!password) return
    setBusy(true)
    setError(null)
    try {
      await api.login(password)
      setPassword('')
      onSuccess()
    } catch (err) {
      if (err instanceof HttpError) {
        if (err.status === 401) setError('Incorrect presenter password.')
        else if (err.status === 429) setError('Too many attempts. Please wait a moment and try again.')
        else setError(err.message)
      } else {
        setError('The observability service could not be reached.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-line bg-panel p-8 shadow-2xl shadow-black/40">
        <div className="flex items-center gap-3">
          <Logo className="size-10" />
          <div>
            <p className="text-lg font-semibold tracking-tight">MapleTrust Financial</p>
            <p className="text-sm text-ink-2">Live Application Observability</p>
          </div>
        </div>
        <div className="mt-6 inline-flex items-center gap-2 rounded-md border border-line bg-panel-2 px-2.5 py-1 text-xs font-medium text-ink-2">
          <LockKeyhole className="size-3.5" aria-hidden="true" />
          Presenter access only
        </div>
        {notice && (
          <p className="mt-4 rounded-md border border-line bg-panel-2 px-3 py-2 text-sm text-ink-2" role="status">
            {notice}
          </p>
        )}
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="presenter-password" className="block text-sm font-medium text-ink-2">
              Presenter password
            </label>
            <input
              id="presenter-password"
              type="password"
              autoComplete="current-password"
              autoFocus
              required
              maxLength={256}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'login-error' : undefined}
              className="mt-1.5 block w-full rounded-md border border-line-strong bg-canvas px-3 py-2.5 text-base text-ink placeholder:text-ink-3 focus:border-sky-400 focus:outline-none"
            />
          </div>
          {error && (
            <p id="login-error" role="alert" className="text-sm text-red-300">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy || !password}
            className="w-full rounded-md bg-emerald-500 px-4 py-2.5 text-base font-semibold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? 'Signing in…' : 'Open dashboard'}
          </button>
        </form>
      </div>
    </main>
  )
}
