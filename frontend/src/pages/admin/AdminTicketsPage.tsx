import { ChevronRight, LifeBuoy, MessageSquare } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { Card, PageHeader, Pagination, StatusBadge, Tabs, cx, table } from '../../components/ui'
import { api } from '../../lib/api'
import { date, sentenceCase } from '../../lib/format'
import type { AdminOverview, AdminTicketRow, Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { countLabel, FilterBar, SearchInput, TICKET_STATUSES, TableState, THead, useUrlFilters } from './components/shared'

const PAGE_SIZE = 25

export default function AdminTicketsPage() {
  const navigate = useNavigate()
  const f = useUrlFilters(['status', 'q'] as const)
  const { data, error, loading, reload } = useApi(
    () => api.get<Page<AdminTicketRow>>('/admin/support/tickets', { status: f.values.status, q: f.values.q, page: f.page, page_size: PAGE_SIZE }),
    [f.values.status, f.values.q, f.page],
  )
  // Per-status counts for the tabs; the queue still works if this fails.
  const counts = useApi(() => api.get<AdminOverview>('/admin/overview').then((o) => o.tickets_by_status), []).data

  const tabs = [
    { value: '', label: 'All', count: counts ? Object.values(counts).reduce((s, c) => s + c, 0) : undefined },
    ...TICKET_STATUSES.map((s) => ({ value: s as string, label: sentenceCase(s), count: counts ? counts[s] ?? 0 : undefined })),
  ]

  return (
    <>
      <PageHeader eyebrow="Operations" title="Support tickets" description="Secure messages from customers. Open a ticket to reply, reprioritize or assign it to yourself." />
      <Card>
        <div className="px-5 pt-2">
          <Tabs items={tabs} value={f.values.status} onChange={(status) => f.set({ status })} />
        </div>
        <FilterBar showClear={!!f.values.q} onClear={() => f.set({ q: '' })}>
          <SearchInput className="w-full max-w-md" value={f.values.q} onChange={(q) => f.set({ q })} placeholder="Search by subject, reference or customer last name" />
          {data && <span className="ml-auto self-center text-[13px] text-slate-500 tabular">{countLabel(data.total, 'ticket')}</span>}
        </FilterBar>
        <TableState
          loading={loading}
          error={error}
          onRetry={reload}
          empty={data ? data.items.length === 0 : undefined}
          emptyIcon={<LifeBuoy className="h-5 w-5" />}
          emptyTitle={f.values.status ? `No ${sentenceCase(f.values.status).toLowerCase()} tickets` : 'No tickets match'}
          emptyDescription="Try another status or search term."
          columns={7}
        >
          <div className={table.wrap}>
            <table className={table.table}>
              <THead columns={['Reference', 'Subject', 'Customer', 'Category', 'Status', 'Priority', 'Assigned to', '>Messages', 'Updated', '']} />
              <tbody>
                {data?.items.map((t) => (
                  <tr key={t.id} className={cx(table.tr, 'cursor-pointer')} onClick={() => navigate(`/admin/support/${t.id}`)}>
                    <td className={table.td}>
                      <Link to={`/admin/support/${t.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-navy-800 hover:underline">{t.reference}</Link>
                    </td>
                    <td className={cx(table.td, 'max-w-[280px] truncate font-medium text-slate-900')} title={t.subject}>{t.subject}</td>
                    <td className={table.td}>
                      <Link to={`/admin/customers/${t.customer_id}`} onClick={(e) => e.stopPropagation()} className="text-navy-800 hover:underline">{t.customer_name}</Link>
                    </td>
                    <td className={table.td}>{sentenceCase(t.category)}</td>
                    <td className={table.td}><StatusBadge status={t.status} /></td>
                    <td className={table.td}><StatusBadge status={t.priority} /></td>
                    <td className={table.td}>{t.assigned_to ?? <span className="text-slate-400">Unassigned</span>}</td>
                    <td className={cx(table.td, 'tabular text-right')}>
                      <span className="inline-flex items-center gap-1 text-slate-600"><MessageSquare className="h-3.5 w-3.5 text-slate-400" />{t.message_count}</span>
                    </td>
                    <td className={cx(table.td, 'tabular text-slate-600')}>{date(t.updated_at)}</td>
                    <td className={cx(table.td, 'w-8 text-slate-300')}><ChevronRight className="h-4 w-4" aria-hidden="true" /></td>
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
