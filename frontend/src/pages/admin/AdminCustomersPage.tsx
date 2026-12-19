import { ChevronRight, Lock, Users } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { Badge, Card, PageHeader, Pagination, StatusBadge, cx, table } from '../../components/ui'
import { api } from '../../lib/api'
import { date, dateTime, money } from '../../lib/format'
import type { AdminCustomerRow, Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { countLabel, FilterBar, FilterSelect, SearchInput, TableState, THead, toOptions, useUrlFilters } from './components/shared'

const PAGE_SIZE = 25

export default function AdminCustomersPage() {
  const navigate = useNavigate()
  const f = useUrlFilters(['q', 'status'] as const)
  const { data, error, loading, reload } = useApi(
    () => api.get<Page<AdminCustomerRow>>('/admin/customers', { q: f.values.q, status: f.values.status, page: f.page, page_size: PAGE_SIZE }),
    [f.values.q, f.values.status, f.page],
  )

  return (
    <>
      <PageHeader eyebrow="Operations" title="Customers" description="Search customer profiles, review status and open a record to take action." />
      <Card>
        <FilterBar showClear={f.active} onClear={f.clear}>
          <SearchInput className="w-full max-w-md" value={f.values.q} onChange={(q) => f.set({ q })} placeholder="Search by name, email or customer number" />
          <FilterSelect className="w-44" label="Status" value={f.values.status} onChange={(status) => f.set({ status })} options={toOptions(['active', 'suspended'])} allLabel="All statuses" />
          {data && <span className="ml-auto self-center text-[13px] text-slate-500 tabular">{countLabel(data.total, 'customer')}</span>}
        </FilterBar>
        <TableState
          loading={loading}
          error={error}
          onRetry={reload}
          empty={data ? data.items.length === 0 : undefined}
          emptyIcon={<Users className="h-5 w-5" />}
          emptyTitle="No customers match these filters"
          emptyDescription="Try a different name, email or customer number, or clear the filters."
          columns={7}
        >
          <div className={table.wrap}>
            <table className={table.table}>
              <THead columns={['Customer', 'Customer no.', 'Location', 'Status', '>Accounts', '>Deposits', 'Last sign-in', 'Customer since', '']} />
              <tbody>
                {data?.items.map((c) => (
                  <tr key={c.id} className={cx(table.tr, 'cursor-pointer')} onClick={() => navigate(`/admin/customers/${c.id}`)}>
                    <td className={table.td}>
                      <Link to={`/admin/customers/${c.id}`} className="font-medium text-navy-800 hover:underline" onClick={(e) => e.stopPropagation()}>{c.full_name}</Link>
                      <div className="text-[12.5px] text-slate-500">{c.email}</div>
                    </td>
                    <td className={cx(table.td, 'tabular')}>{c.customer_number}</td>
                    <td className={table.td}>{c.city}, {c.province}</td>
                    <td className={table.td}>
                      <span className="inline-flex items-center gap-1.5">
                        <StatusBadge status={c.status} />
                        {c.locked && <Badge tone="amber"><Lock className="mr-1 h-3 w-3" />Locked</Badge>}
                      </span>
                    </td>
                    <td className={cx(table.td, 'tabular text-right')}>{c.account_count}</td>
                    <td className={cx(table.td, 'tabular text-right font-medium text-slate-900')}>{money(c.total_deposits)}</td>
                    <td className={cx(table.td, 'tabular text-slate-600')}>{c.last_login_at ? dateTime(c.last_login_at) : <span className="text-slate-400">Never</span>}</td>
                    <td className={cx(table.td, 'tabular text-slate-600')}>{date(c.customer_since)}</td>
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
