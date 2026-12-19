import { Clock, LogOut } from 'lucide-react'
import { fmtUptime } from '../format'
import type { ConnectionState } from '../types'
import { Logo } from './Logo'

const INDICATOR: Record<ConnectionState | 'paused', { label: string; dot: string; text: string }> = {
  live: { label: 'Live', dot: 'bg-emerald-400', text: 'text-emerald-300' },
  paused: { label: 'Paused', dot: 'bg-amber-400', text: 'text-amber-300' },
  connecting: { label: 'Connecting', dot: 'bg-sky-400', text: 'text-sky-300' },
  reconnecting: { label: 'Reconnecting', dot: 'bg-amber-400', text: 'text-amber-300' },
  disconnected: { label: 'Disconnected', dot: 'bg-red-500', text: 'text-red-300' },
}

interface Props {
  connection: ConnectionState
  paused: boolean
  uptime: number | null
  onLogout: () => void
}

export function Header({ connection, paused, uptime, onLogout }: Props) {
  const key = connection === 'live' && paused ? 'paused' : connection
  const ind = INDICATOR[key]
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-panel px-5 py-2.5">
      <div className="flex items-center gap-3">
        <Logo className="size-8" />
        <h1 className="text-lg font-semibold tracking-tight">
          MapleTrust Financial
          <span className="mx-2 text-ink-3" aria-hidden="true">·</span>
          <span className="font-medium text-ink-2">Live Application Observability</span>
        </h1>
        <span className="rounded border border-line-strong px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-ink-2">
          Presenter view
        </span>
      </div>

      <div className="ml-auto flex items-center gap-5">
        <div
          className={`flex items-center gap-2 rounded-full border border-line bg-panel-2 px-3 py-1 text-sm font-semibold ${ind.text}`}
          role="status"
          aria-live="polite"
          title={paused ? 'Request table paused; live metrics continue updating' : undefined}
        >
          <span className="relative flex size-2.5">
            {key === 'live' && <span className={`absolute inline-flex size-full animate-ping rounded-full opacity-60 ${ind.dot}`} />}
            <span className={`relative inline-flex size-2.5 rounded-full ${ind.dot}`} />
          </span>
          {ind.label}
        </div>
        <div className="flex items-center gap-2 text-sm text-ink-2">
          <Clock className="size-4 text-ink-3" aria-hidden="true" />
          <span>Application uptime</span>
          <span className="font-semibold tabular-nums text-ink">{uptime === null ? '—' : fmtUptime(uptime)}</span>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="flex items-center gap-1.5 rounded-md border border-line-strong px-3 py-1.5 text-sm font-medium text-ink-2 hover:bg-panel-2 hover:text-ink"
        >
          <LogOut className="size-4" aria-hidden="true" />
          Sign out
        </button>
      </div>
    </header>
  )
}
