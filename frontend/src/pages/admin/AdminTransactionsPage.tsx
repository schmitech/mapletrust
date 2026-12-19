import { ArrowRightLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, Card, PageHeader, Pagination } from '../../components/ui'
import { api } from '../../lib/api'
import { money } from '../../lib/format'
import type { AdminTransactionRow, Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { LARGE_AMOUNT, TransactionTable } from './components/TransactionTable'
import { countLabel, FilterBar, FilterSelect, SearchInput, TableState, toOptions, useUrlFilters } from './components/shared'

const PAGE_SIZE = 50
const CATEGORIES = [
  'Bills & Utilities', 'Credit Card Payment', 'Dining', 'Entertainment', 'Fees & Interest', 'Groceries',
  'Health', 'Income', 'Shopping', 'Transfer', 'Transportation', 'Travel',
]
const CHANNELS = ['pos', 'online', 'transfer', 'bill_payment', 'deposit', 'interest'] as const
const channelOptions = toOptions(CHANNELS).map((o) => (o.value === 'pos' ? { ...o, label: 'Point of sale' } : o))

const dateInput = 'block h-10 rounded-lg border bg-white px-3 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-navy-500/30'

export default function AdminTransactionsPage() {
  const f = useUrlFilters(['q', 'min_amount', 'start_date', 'end_date', 'category', 'channel'] as const)
  const [minText, setMinText] = useState(f.values.min_amount)
  useEffect(() => setMinText(f.values.min_amount), [f.values.min_amount])

  const rangeError = f.values.start_date && f.values.end_date && f.values.start_date > f.values.end_date
    ? 'Start date must be on or before the end date.' : null
  const minInvalid = minText !== '' && !(Number(minText) >= 0)

  const { data, error, loading, reload } = useApi(
    () => (rangeError ? Promise.reject(new Error(rangeError)) : api.get<Page<AdminTransactionRow>>('/admin/transactions', { ...f.values, page: f.page, page_size: PAGE_SIZE })),
    [f.values.q, f.values.min_amount, f.values.start_date, f.values.end_date, f.values.category, f.values.channel, f.page, rangeError],
  )

  const applyMin = () => {
    if (minInvalid) return
    const v = minText === '' ? '' : String(Number(minText))
    if (v !== f.values.min_amount) f.set({ min_amount: v })
  }
  const largeOnly = f.values.min_amount === String(LARGE_AMOUNT)

  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Transaction monitoring"
        description={`Posted transactions across all customers. Amounts of ${money(LARGE_AMOUNT)} or more are flagged for review.`}
        actions={
          <Button variant={largeOnly ? 'primary' : 'secondary'} size="sm" onClick={() => f.set({ min_amount: largeOnly ? '' : String(LARGE_AMOUNT) })}>
            {largeOnly ? 'Showing large transactions' : `Large transactions (≥ ${money(LARGE_AMOUNT)})`}
          </Button>
        }
      />
      <Card>
        <FilterBar showClear={f.active} onClear={f.clear}>
          <SearchInput className="w-full max-w-sm" value={f.values.q} onChange={(q) => f.set({ q })} placeholder="Search transactions" />
          <label className="block w-36">
            <span className="mb-1 block text-[12px] font-medium text-slate-500">Minimum amount</span>
            <input
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              placeholder="$0.00"
              value={minText}
              onChange={(e) => setMinText(e.target.value)}
              onBlur={applyMin}
              onKeyDown={(e) => e.key === 'Enter' && applyMin()}
              aria-invalid={minInvalid || undefined}
              className={`${dateInput} w-full ${minInvalid ? 'border-red-400' : 'border-slate-300 focus:border-navy-500'}`}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-slate-500">From</span>
            <input type="date" value={f.values.start_date} max={f.values.end_date || undefined} onChange={(e) => f.set({ start_date: e.target.value })}
              className={`${dateInput} ${rangeError ? 'border-red-400' : 'border-slate-300 focus:border-navy-500'}`} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] font-medium text-slate-500">To</span>
            <input type="date" value={f.values.end_date} min={f.values.start_date || undefined} onChange={(e) => f.set({ end_date: e.target.value })}
              className={`${dateInput} ${rangeError ? 'border-red-400' : 'border-slate-300 focus:border-navy-500'}`} />
          </label>
          <FilterSelect className="w-48" label="Category" value={f.values.category} onChange={(category) => f.set({ category })} options={CATEGORIES.map((c) => ({ value: c, label: c }))} allLabel="All categories" />
          <FilterSelect className="w-40" label="Channel" value={f.values.channel} onChange={(channel) => f.set({ channel })} options={channelOptions} allLabel="All channels" />
        </FilterBar>
        {minInvalid && <p className="px-5 pt-3 text-[12.5px] text-red-700" role="alert">Enter a minimum amount of zero or more.</p>}
        {data && !rangeError && (
          <div className="px-5 pt-3 text-[13px] text-slate-500 tabular">{countLabel(data.total, 'transaction matches', 'transactions match')}</div>
        )}
        <TableState
          loading={loading}
          error={rangeError ?? error}
          onRetry={reload}
          empty={data ? data.items.length === 0 : undefined}
          emptyIcon={<ArrowRightLeft className="h-5 w-5" />}
          emptyTitle="No transactions match these filters"
          emptyDescription="Widen the date range, lower the minimum amount or clear the filters."
          columns={8}
        >
          {data && <TransactionTable rows={data.items} showReference />}
        </TableState>
        {data && !rangeError && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onChange={f.setPage} />}
      </Card>
    </>
  )
}
