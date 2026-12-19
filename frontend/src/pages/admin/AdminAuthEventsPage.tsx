import { ShieldCheck } from 'lucide-react'
import { Card, PageHeader, Pagination, cx, table } from '../../components/ui'
import { api } from '../../lib/api'
import { dateTime, sentenceCase } from '../../lib/format'
import type { AuthEvent, Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { countLabel, EventTypeBadge, FilterBar, FilterSelect, Mono, SearchInput, SuccessBadge, TableState, THead, toOptions, useUrlFilters } from './components/shared'

const PAGE_SIZE = 50
const EVENT_TYPES = ['login_success', 'login_failure', 'logout', 'session_expired', 'password_change', 'account_locked'] as const

/** Compact browser/OS summary from a user agent string. */
function agentSummary(ua: string | null) {
  if (!ua) return '—'
  if (/curl|python|httpie|wget|go-http/i.test(ua)) return ua.split(' ')[0]
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Other'
  const os = /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : ''
  return os ? `${browser} on ${os}` : browser
}

export default function AdminAuthEventsPage() {
  const f = useUrlFilters(['event_type', 'success', 'q'] as const)
  const { data, error, loading, reload } = useApi(
    () => api.get<Page<AuthEvent>>('/admin/auth-events', { ...f.values, page: f.page, page_size: PAGE_SIZE }),
    [f.values.event_type, f.values.success, f.values.q, f.page],
  )

  return (
    <>
      <PageHeader eyebrow="Oversight" title="Authentication history" description="Every sign-in, sign-out, failed attempt, lockout and password change, newest first." />
      <Card>
        <FilterBar showClear={f.active} onClear={f.clear}>
          <SearchInput className="w-full max-w-md" value={f.values.q} onChange={(q) => f.set({ q })} placeholder="Search by email, IP address or correlation ID" />
          <FilterSelect className="w-48" label="Event type" value={f.values.event_type} onChange={(event_type) => f.set({ event_type })} options={toOptions(EVENT_TYPES)} allLabel="All events" />
          <FilterSelect className="w-36" label="Result" value={f.values.success} onChange={(success) => f.set({ success })} options={[{ value: 'true', label: 'Success' }, { value: 'false', label: 'Failure' }]} allLabel="Any result" />
          {data && <span className="ml-auto self-center text-[13px] text-slate-500 tabular">{countLabel(data.total, 'event')}</span>}
        </FilterBar>
        <TableState
          loading={loading}
          error={error}
          onRetry={reload}
          empty={data ? data.items.length === 0 : undefined}
          emptyIcon={<ShieldCheck className="h-5 w-5" />}
          emptyTitle={f.active ? 'No events match these filters' : 'No authentication events recorded yet'}
          emptyDescription={f.active
            ? 'Try a different event type, result or search term.'
            : 'This history is not pre-seeded. Events appear here as customers and staff sign in, sign out or change passwords.'}
          columns={7}
        >
          <div className={table.wrap}>
            <table className={table.table}>
              <THead columns={['Time', 'Event', 'Result', 'Email', 'IP address', 'Client', 'Correlation ID']} />
              <tbody>
                {data?.items.map((e) => (
                  <tr key={e.id} className={cx(table.tr, !e.success && 'bg-red-50/40 hover:bg-red-50/70')}>
                    <td className={cx(table.td, 'tabular text-slate-600')}>{dateTime(e.created_at)}</td>
                    <td className={table.td}><EventTypeBadge type={e.event_type} /></td>
                    <td className={table.td}>
                      <SuccessBadge success={e.success} />
                      {e.reason && <span className="ml-1.5 text-[12px] text-slate-500">{sentenceCase(e.reason)}</span>}
                    </td>
                    <td className={cx(table.td, 'font-medium text-slate-900')}>{e.email ?? <span className="font-normal text-slate-400">Unknown</span>}</td>
                    <td className={cx(table.td, 'tabular')}>{e.ip_address ?? '—'}</td>
                    <td className={cx(table.td, 'text-slate-600')} title={e.user_agent ?? undefined}>{agentSummary(e.user_agent)}</td>
                    <td className={table.td}>
                      {e.correlation_id ? (
                        <button type="button" onClick={() => f.set({ q: e.correlation_id ?? '' })} title={`Filter by ${e.correlation_id}`} className="hover:underline">
                          <Mono value={e.correlation_id} />
                        </button>
                      ) : <Mono value={null} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TableState>
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onChange={f.setPage} />}
      </Card>
    </>
  )
}
