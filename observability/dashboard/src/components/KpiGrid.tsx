import {
  Activity,
  Ban,
  CheckCircle2,
  Gauge,
  KeyRound,
  ServerCrash,
  ShieldX,
  Timer,
  TimerReset,
  TriangleAlert,
  UserCheck,
  UserX,
  type LucideIcon,
} from 'lucide-react'
import { fmtInt, fmtMs } from '../format'
import type { Metrics } from '../types'

interface Tile {
  label: string
  hint: string
  value: string
  icon: LucideIcon
  tone?: string
}

function tiles(m: Metrics | null): Tile[] {
  const v = (fn: (m: Metrics) => string) => (m ? fn(m) : '—')
  return [
    { label: 'Total requests', hint: 'Since start', value: v((m) => fmtInt(m.total_requests)), icon: Activity },
    { label: 'Requests / sec', hint: 'Last 10 s average', value: v((m) => m.requests_per_second.toFixed(1)), icon: Gauge },
    { label: 'Successful', hint: 'Status below 400', value: v((m) => fmtInt(m.successful_requests)), icon: CheckCircle2, tone: 'text-emerald-400' },
    { label: 'Client errors (4xx)', hint: 'Since start', value: v((m) => fmtInt(m.client_errors)), icon: TriangleAlert, tone: 'text-amber-400' },
    { label: 'Server errors (5xx)', hint: 'Since start', value: v((m) => fmtInt(m.server_errors)), icon: ServerCrash, tone: 'text-red-400' },
    { label: 'Avg response', hint: 'All requests', value: v((m) => fmtMs(m.avg_response_ms)), icon: Timer },
    { label: 'P95 response', hint: 'Last 5 minutes', value: v((m) => fmtMs(m.p95_response_ms)), icon: TimerReset },
    {
      label: 'Active sessions',
      hint: 'Authenticated',
      value: v((m) => (m.active_sessions === null ? '—' : fmtInt(m.active_sessions))),
      icon: KeyRound,
    },
    { label: 'Auth successes', hint: 'Sign-in succeeded', value: v((m) => fmtInt(m.auth_successes)), icon: UserCheck },
    { label: 'Auth failures', hint: 'Sign-in failed', value: v((m) => fmtInt(m.auth_failures)), icon: UserX },
    { label: 'Authorization denials', hint: 'Access refused', value: v((m) => fmtInt(m.authz_denials)), icon: ShieldX },
    { label: 'Rate-limit events', hint: 'Throttled', value: v((m) => fmtInt(m.rate_limit_events)), icon: Ban },
  ]
}

export function KpiGrid({ metrics }: { metrics: Metrics | null }) {
  return (
    <section aria-label="Live metrics" className="grid shrink-0 grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-12">
      {tiles(metrics).map((t) => (
        <div key={t.label} className="min-w-0 rounded-lg border border-line bg-panel px-3.5 py-3">
          <div className="flex items-start justify-between gap-2">
            <p className="line-clamp-2 min-h-8 text-[13px] leading-4 font-semibold text-ink-2">
              {t.label}
            </p>
            <t.icon className={`size-4 shrink-0 ${t.tone ?? 'text-ink-3'}`} aria-hidden="true" />
          </div>
          <p className="mt-1 text-[28px] leading-9 font-semibold tracking-tight tabular-nums text-ink">{t.value}</p>
          <p className="truncate text-xs text-ink-3" title={t.hint}>{t.hint}</p>
        </div>
      ))}
    </section>
  )
}
