import { ClipboardList } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Badge, Card, PageHeader, Pagination, cx, table } from '../../components/ui'
import { api } from '../../lib/api'
import { dateTime, sentenceCase } from '../../lib/format'
import type { AuditLog, Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { countLabel, FilterBar, FilterSelect, Mono, SearchInput, TableState, THead, useUrlFilters } from './components/shared'

const PAGE_SIZE = 50
const ACTION_PREFIXES = [
  { value: 'admin.', label: 'Staff actions' },
  { value: 'transfer.', label: 'Transfers' },
  { value: 'payment.', label: 'Bill payments' },
  { value: 'payee.', label: 'Payees' },
  { value: 'profile.', label: 'Profile changes' },
  { value: 'password.', label: 'Password changes' },
  { value: 'ticket.', label: 'Support tickets' },
  { value: 'document.', label: 'Documents' },
  { value: 'transactions.', label: 'Transaction exports' },
]

const fmtValue = (v: unknown) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v))

/** Key/value chips for the details object, with the raw JSON one click away. */
function Details({ details }: { details: Record<string, unknown> }) {
  const entries = Object.entries(details ?? {})
  if (entries.length === 0) return <span className="text-slate-400">—</span>
  return (
    <details className="group max-w-[460px]">
      <summary className="flex cursor-pointer list-none flex-wrap gap-1.5 whitespace-normal">
        {entries.slice(0, 4).map(([k, v]) => (
          <span key={k} className="inline-flex max-w-[220px] items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[12px]">
            <span className="text-slate-500">{sentenceCase(k)}:</span>
            <span className="truncate font-medium text-slate-800">{fmtValue(v)}</span>
          </span>
        ))}
        {entries.length > 4 && <span className="text-[12px] text-slate-500">+{entries.length - 4} more</span>}
        <span className="text-[12px] font-medium text-navy-700 group-open:hidden">JSON</span>
      </summary>
      <pre className="mt-2 overflow-x-auto rounded-md bg-slate-900 px-3 py-2 text-[12px] leading-relaxed text-slate-100">{JSON.stringify(details, null, 2)}</pre>
    </details>
  )
}

export default function AdminAuditLogsPage() {
  const f = useUrlFilters(['action', 'actor_role', 'q'] as const)
  const [actionText, setActionText] = useState(f.values.action)
  useEffect(() => setActionText(f.values.action), [f.values.action])
  const { data, error, loading, reload } = useApi(
    () => api.get<Page<AuditLog>>('/admin/audit-logs', { ...f.values, page: f.page, page_size: PAGE_SIZE }),
    [f.values.action, f.values.actor_role, f.values.q, f.page],
  )
  const presetMatch = ACTION_PREFIXES.some((p) => p.value === f.values.action)

  return (
    <>
      <PageHeader eyebrow="Oversight" title="Audit logs" description="Record of customer and staff actions that change or reveal banking data, newest first." />
      <Card>
        <FilterBar showClear={f.active} onClear={f.clear}>
          <SearchInput className="w-full max-w-sm" value={f.values.q} onChange={(q) => f.set({ q })} placeholder="Search actor email, resource or correlation ID" />
          <FilterSelect className="w-48" label="Action group" value={presetMatch ? f.values.action : ''} onChange={(action) => f.set({ action })} options={ACTION_PREFIXES} allLabel="All actions" />
          <label className="block w-56">
            <span className="mb-1 block text-[12px] font-medium text-slate-500">Action contains</span>
            <input
              value={actionText}
              maxLength={80}
              placeholder="e.g. status_changed"
              onChange={(e) => setActionText(e.target.value)}
              onBlur={() => actionText.trim() !== f.values.action && f.set({ action: actionText.trim() })}
              onKeyDown={(e) => e.key === 'Enter' && f.set({ action: actionText.trim() })}
              className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/30"
            />
          </label>
          <FilterSelect className="w-36" label="Actor role" value={f.values.actor_role} onChange={(actor_role) => f.set({ actor_role })} options={[{ value: 'admin', label: 'Staff' }, { value: 'customer', label: 'Customer' }]} allLabel="Any role" />
          {data && <span className="ml-auto self-center text-[13px] text-slate-500 tabular">{countLabel(data.total, 'entry', 'entries')}</span>}
        </FilterBar>
        <TableState
          loading={loading}
          error={error}
          onRetry={reload}
          empty={data ? data.items.length === 0 : undefined}
          emptyIcon={<ClipboardList className="h-5 w-5" />}
          emptyTitle={f.active ? 'No audit entries match these filters' : 'No audit entries recorded yet'}
          emptyDescription={f.active
            ? 'Try a broader action, another role or a different search term.'
            : 'The audit log is not pre-seeded. Entries appear as customers and staff make transfers, payments, profile changes and administrative actions.'}
          columns={7}
        >
          <div className={table.wrap}>
            <table className={table.table}>
              <THead columns={['Time', 'Actor', 'Action', 'Resource', 'Details', 'IP address', 'Correlation ID']} />
              <tbody>
                {data?.items.map((l) => (
                  <tr key={l.id} className={cx(table.tr, 'align-top')}>
                    <td className={cx(table.td, 'tabular text-slate-600')}>{dateTime(l.created_at)}</td>
                    <td className={table.td}>
                      <div className="font-medium text-slate-900">{l.actor_email ?? <span className="font-normal text-slate-400">System</span>}</div>
                      {l.actor_role && <Badge tone={l.actor_role === 'admin' ? 'navy' : 'neutral'} className="mt-0.5">{l.actor_role === 'admin' ? 'Staff' : 'Customer'}</Badge>}
                    </td>
                    <td className={table.td}>
                      <button type="button" onClick={() => f.set({ action: l.action })} className="font-mono text-[12.5px] text-navy-800 hover:underline" title="Filter by this action">{l.action}</button>
                    </td>
                    <td className={table.td}>
                      <div className="text-slate-800">{sentenceCase(l.resource_type)}</div>
                      <Mono value={l.resource_id} />
                    </td>
                    <td className={cx(table.td, 'whitespace-normal')}><Details details={l.details} /></td>
                    <td className={cx(table.td, 'tabular')}>{l.ip_address ?? '—'}</td>
                    <td className={table.td}>
                      {l.correlation_id ? (
                        <button type="button" onClick={() => f.set({ q: l.correlation_id ?? '' })} title={`Filter by ${l.correlation_id}`} className="hover:underline">
                          <Mono value={l.correlation_id} />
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
