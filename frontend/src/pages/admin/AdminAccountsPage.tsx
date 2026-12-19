import { Wallet } from 'lucide-react'
import { Link } from 'react-router'
import { Card, PageHeader, Pagination, StatusBadge, cx, table } from '../../components/ui'
import { api } from '../../lib/api'
import { date, money, sentenceCase } from '../../lib/format'
import type { AdminAccountRow, Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { AccountStatusButton } from './components/AccountStatusButton'
import { countLabel, FilterBar, FilterSelect, SearchInput, TableState, THead, toOptions, useUrlFilters } from './components/shared'

const PAGE_SIZE = 25

export default function AdminAccountsPage() {
  const f = useUrlFilters(['q', 'account_type', 'status'] as const)
  const { data, error, loading, reload, setData } = useApi(
    () => api.get<Page<AdminAccountRow>>('/admin/accounts', { ...f.values, page: f.page, page_size: PAGE_SIZE }),
    [f.values.q, f.values.account_type, f.values.status, f.page],
  )

  const replaceRow = (row: AdminAccountRow) => data && setData({ ...data, items: data.items.map((a) => (a.id === row.id ? row : a)) })

  return (
    <>
      <PageHeader eyebrow="Operations" title="Accounts" description="All customer deposit and credit accounts. Freeze an account to block transfers and bill payments." />
      <Card>
        <FilterBar showClear={f.active} onClear={f.clear}>
          <SearchInput className="w-full max-w-md" value={f.values.q} onChange={(q) => f.set({ q })} placeholder="Search by account number, customer name or number" />
          <FilterSelect className="w-40" label="Type" value={f.values.account_type} onChange={(account_type) => f.set({ account_type })} options={toOptions(['chequing', 'savings', 'credit'])} allLabel="All types" />
          <FilterSelect className="w-40" label="Status" value={f.values.status} onChange={(status) => f.set({ status })} options={toOptions(['active', 'frozen', 'closed'])} allLabel="All statuses" />
          {data && <span className="ml-auto self-center text-[13px] text-slate-500 tabular">{countLabel(data.total, 'account')}</span>}
        </FilterBar>
        <TableState
          loading={loading}
          error={error}
          onRetry={reload}
          empty={data ? data.items.length === 0 : undefined}
          emptyIcon={<Wallet className="h-5 w-5" />}
          emptyTitle="No accounts match these filters"
          emptyDescription="Adjust the search or filters to see more accounts."
          columns={7}
        >
          <div className={table.wrap}>
            <table className={table.table}>
              <THead columns={['Account number', 'Product', 'Customer', 'Status', '>Balance', '>Available', '>Credit limit', 'Opened', '>Action']} />
              <tbody>
                {data?.items.map((a) => (
                  <tr key={a.id} className={cx(table.tr, a.status === 'frozen' && 'bg-amber-50/50')}>
                    <td className={cx(table.td, 'tabular font-medium text-slate-900')}>{a.account_number}</td>
                    <td className={table.td}>
                      <div>{a.product_name}</div>
                      <div className="text-[12.5px] text-slate-500">{sentenceCase(a.account_type)}</div>
                    </td>
                    <td className={table.td}>
                      <Link to={`/admin/customers/${a.customer_id}`} className="font-medium text-navy-800 hover:underline">{a.customer_name}</Link>
                      <div className="tabular text-[12.5px] text-slate-500">{a.customer_number}</div>
                    </td>
                    <td className={table.td}><StatusBadge status={a.status} /></td>
                    <td className={cx(table.td, 'tabular text-right font-medium text-slate-900')}>{money(a.balance)}</td>
                    <td className={cx(table.td, 'tabular text-right')}>{money(a.available_balance)}</td>
                    <td className={cx(table.td, 'tabular text-right text-slate-600')}>{a.credit_limit ? money(a.credit_limit) : '—'}</td>
                    <td className={cx(table.td, 'tabular text-slate-600')}>{date(a.opened_on)}</td>
                    <td className={cx(table.td, 'text-right')}><AccountStatusButton account={a} onChanged={replaceRow} /></td>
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
