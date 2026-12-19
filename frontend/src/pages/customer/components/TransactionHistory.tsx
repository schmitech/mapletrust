import { Download, ReceiptText, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Amount, Button, Card, CardHeader, EmptyState, ErrorState, Input, Pagination, Select, Skeleton, table, useToast } from '../../../components/ui'
import { api, downloadFile, errorMessage } from '../../../lib/api'
import { date, maskAccount, money } from '../../../lib/format'
import type { Account, Page, Transaction } from '../../../lib/types'
import { useApi } from '../../../lib/useApi'
import { accountName } from './shared'

const PAGE_SIZE = 25
const FILTER_KEYS = ['account', 'start', 'end', 'q', 'category', 'direction'] as const

/**
 * Filterable, paginated transaction list. Filters live in the URL so the
 * browser back button restores them after opening a transaction.
 * With `accountId` the list is scoped to one account; otherwise an account
 * selector is shown and the cross-account endpoint is used.
 */
export function TransactionHistory({ accountId, accounts }: { accountId?: string; accounts: Account[] }) {
  const toast = useToast()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const selectedAccount = accountId ?? params.get('account') ?? ''
  const start = params.get('start') ?? ''
  const end = params.get('end') ?? ''
  const q = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const direction = params.get('direction') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)

  const [search, setSearch] = useState(q)
  const [exporting, setExporting] = useState(false)
  const rangeError = start && end && start > end ? 'The start date must be on or before the end date.' : null

  const update = (changes: Record<string, string>, keepPage = false) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(changes)) {
          if (v) next.set(k, v)
          else next.delete(k)
        }
        if (!keepPage) next.delete('page')
        return next
      },
      { replace: true },
    )
  }

  // Debounce the free-text search into the URL.
  useEffect(() => {
    if (search === q) return
    const t = setTimeout(() => update({ q: search.trim() }), 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const categories = useApi(() => api.get<string[]>('/transactions/categories'), [])

  const filters = {
    start_date: start,
    end_date: end,
    q,
    category,
    direction,
  }
  const { data, error, loading, reload } = useApi(
    () =>
      rangeError
        ? Promise.resolve(null)
        : accountId
          ? api.get<Page<Transaction>>(`/accounts/${accountId}/transactions`, { ...filters, page, page_size: PAGE_SIZE })
          : api.get<Page<Transaction>>('/transactions', { ...filters, account_id: selectedAccount, page, page_size: PAGE_SIZE }),
    [accountId, selectedAccount, start, end, q, category, direction, page, rangeError],
  )

  const byId = new Map(accounts.map((a) => [a.id, a]))
  const hasFilters = FILTER_KEYS.some((k) => k !== 'account' && params.get(k))

  const exportCsv = async () => {
    setExporting(true)
    try {
      await downloadFile(`/accounts/${selectedAccount}/transactions/export`, filters, 'transactions.csv')
      toast('success', 'Your CSV export has been downloaded.')
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  const clearFilters = () => {
    setSearch('')
    update({ start: '', end: '', q: '', category: '', direction: '' })
  }

  return (
    <Card>
      <CardHeader
        title="Transaction history"
        description={data ? `${data.total.toLocaleString('en-CA')} transaction${data.total === 1 ? '' : 's'}${hasFilters ? ' match your filters' : ''}` : 'Search and filter posted transactions'}
        action={
          selectedAccount ? (
            <Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} loading={exporting} disabled={!!rangeError} onClick={exportCsv}>
              Export CSV
            </Button>
          ) : (
            <span className="text-[12.5px] text-slate-500">Select an account to export CSV</span>
          )
        }
      />

      <div className="grid gap-3 border-b border-slate-100 px-5 py-4 md:grid-cols-2 xl:grid-cols-6">
        {!accountId && (
          <div className="xl:col-span-1">
            <label htmlFor="txn-account" className="mb-1.5 block text-[12.5px] font-medium text-slate-600">Account</label>
            <Select id="txn-account" value={selectedAccount} onChange={(e) => update({ account: e.target.value })}>
              <option value="">All accounts</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{accountName(a)} {maskAccount(a.account_number)}</option>
              ))}
            </Select>
          </div>
        )}
        <div className={accountId ? 'xl:col-span-2' : 'xl:col-span-1'}>
          <label htmlFor="txn-search" className="mb-1.5 block text-[12.5px] font-medium text-slate-600">Search</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <Input id="txn-search" type="search" className="pl-9" placeholder="Merchant, description, ref." maxLength={80} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        <div>
          <label htmlFor="txn-start" className="mb-1.5 block text-[12.5px] font-medium text-slate-600">From</label>
          <Input id="txn-start" type="date" value={start} max={end || undefined} invalid={!!rangeError} onChange={(e) => update({ start: e.target.value })} />
        </div>
        <div>
          <label htmlFor="txn-end" className="mb-1.5 block text-[12.5px] font-medium text-slate-600">To</label>
          <Input id="txn-end" type="date" value={end} min={start || undefined} invalid={!!rangeError} onChange={(e) => update({ end: e.target.value })} />
        </div>
        <div>
          <label htmlFor="txn-category" className="mb-1.5 block text-[12.5px] font-medium text-slate-600">Category</label>
          <Select id="txn-category" value={category} onChange={(e) => update({ category: e.target.value })}>
            <option value="">All categories</option>
            {(categories.data ?? []).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="txn-direction" className="mb-1.5 block text-[12.5px] font-medium text-slate-600">Type</label>
          <Select id="txn-direction" value={direction} onChange={(e) => update({ direction: e.target.value })}>
            <option value="">Credits and debits</option>
            <option value="credit">Credits (money in)</option>
            <option value="debit">Debits (money out)</option>
          </Select>
        </div>
      </div>

      {(rangeError || hasFilters) && (
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-2.5 text-[13px]">
          {rangeError ? <span className="text-red-700" role="alert">{rangeError}</span> : <span className="text-slate-500">Filters applied</span>}
          <Button variant="ghost" size="sm" icon={<X className="h-4 w-4" />} onClick={clearFilters}>Clear filters</Button>
        </div>
      )}

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="space-y-3 p-5">
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />)}
        </div>
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={<ReceiptText className="h-5 w-5" />}
          title={hasFilters ? 'No transactions match your filters' : 'No transactions yet'}
          description={hasFilters ? 'Try a different date range, category or search term.' : 'Posted transactions will appear here.'}
          action={hasFilters ? <Button variant="secondary" size="sm" onClick={clearFilters}>Clear filters</Button> : undefined}
        />
      ) : (
        <>
          <div className={`${table.wrap} ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Date</th>
                  <th scope="col" className={table.th}>Description</th>
                  {!accountId && <th scope="col" className={table.th}>Account</th>}
                  <th scope="col" className={table.th}>Category</th>
                  <th scope="col" className={`${table.th} text-right`}>Amount</th>
                  <th scope="col" className={`${table.th} text-right`}>Balance</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((t) => {
                  const acct = byId.get(t.account_id)
                  return (
                    <tr key={t.id} className={`${table.tr} cursor-pointer`} onClick={() => navigate(`/app/transactions/${t.id}`)}>
                      <td className={`${table.td} tabular text-slate-500`}>{date(t.posted_at)}</td>
                      <td className={`${table.td} max-w-[420px] truncate whitespace-normal`}>
                        <Link to={`/app/transactions/${t.id}`} className="font-medium text-slate-900 hover:text-navy-700 hover:underline" onClick={(e) => e.stopPropagation()}>
                          {t.merchant ?? t.description}
                        </Link>
                        {t.merchant && <div className="truncate text-[12.5px] text-slate-500">{t.description}</div>}
                      </td>
                      {!accountId && (
                        <td className={`${table.td} text-[13px]`}>{acct ? `${accountName(acct)} ${maskAccount(acct.account_number)}` : '—'}</td>
                      )}
                      <td className={`${table.td} text-[13px]`}>{t.category}</td>
                      <td className={`${table.td} text-right`}><Amount value={t.amount} /></td>
                      <td className={`${table.td} tabular text-right text-slate-500`}>{money(t.balance_after)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onChange={(p) => update({ page: String(p) }, true)} />
        </>
      )}
    </Card>
  )
}
