import { Download, Eye, FileText } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button, Card, CardHeader, EmptyState, ErrorState, Modal, PageHeader, Select, Skeleton, table, useToast } from '../../components/ui'
import { api, downloadFile, errorMessage } from '../../lib/api'
import { date, maskAccount, money } from '../../lib/format'
import type { Account, Statement } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { accountName } from './components/shared'

const period = (s: Statement) => new Date(`${s.period_start}T12:00:00`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric' })

export default function DocumentsPage() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const accountId = params.get('account') ?? ''
  const year = params.get('year') ?? ''
  const [preview, setPreview] = useState<Statement | null>(null)
  const [downloading, setDownloading] = useState<string | null>(null)

  const accounts = useApi(() => api.get<Account[]>('/accounts'), [])
  // Unfiltered list (for the available years) and the filtered list.
  const all = useApi(() => api.get<Statement[]>('/documents'), [])
  const list = useApi(() => api.get<Statement[]>('/documents', { account_id: accountId, year }), [accountId, year])

  const years = [...new Set((all.data ?? []).map((s) => s.period_start.slice(0, 4)))].sort().reverse()

  const setFilter = (key: string, value: string) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (value) next.set(key, value)
      else next.delete(key)
      return next
    }, { replace: true })

  const download = async (s: Statement) => {
    setDownloading(s.id)
    try {
      await downloadFile(`/documents/${s.id}/download`, undefined, `${s.document_number}.pdf`)
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setDownloading(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Statements" description="Monthly account statements generated from your account activity." />
      <Card>
        <CardHeader
          title="Account statements"
          description={list.data ? `${list.data.length} statement${list.data.length === 1 ? '' : 's'}` : undefined}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="doc-account" className="sr-only">Account</label>
              <Select id="doc-account" className="h-9 w-64 text-[13px]" value={accountId} onChange={(e) => setFilter('account', e.target.value)}>
                <option value="">All accounts</option>
                {(accounts.data ?? []).map((a) => <option key={a.id} value={a.id}>{accountName(a)} {maskAccount(a.account_number)}</option>)}
              </Select>
              <label htmlFor="doc-year" className="sr-only">Year</label>
              <Select id="doc-year" className="h-9 w-32 text-[13px]" value={year} onChange={(e) => setFilter('year', e.target.value)}>
                <option value="">All years</option>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
                {year && !years.includes(year) && <option value={year}>{year}</option>}
              </Select>
            </div>
          }
        />
        {list.error ? (
          <ErrorState message={list.error} onRetry={list.reload} />
        ) : list.loading && !list.data ? (
          <div className="space-y-3 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-9" />)}</div>
        ) : !list.data || list.data.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title="No statements found"
            description={accountId || year ? 'No statements match the selected account and year.' : 'Statements are issued at the end of each month.'}
            action={accountId || year ? <Button variant="secondary" size="sm" onClick={() => setParams({}, { replace: true })}>Clear filters</Button> : undefined}
          />
        ) : (
          <div className={`${table.wrap} ${list.loading ? 'opacity-60' : ''}`}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Statement period</th>
                  <th scope="col" className={table.th}>Account</th>
                  <th scope="col" className={`${table.th} text-right`}>Opening</th>
                  <th scope="col" className={`${table.th} text-right`}>Credits</th>
                  <th scope="col" className={`${table.th} text-right`}>Debits</th>
                  <th scope="col" className={`${table.th} text-right`}>Closing</th>
                  <th scope="col" className={`${table.th} text-right`}>Transactions</th>
                  <th scope="col" className={`${table.th} text-right`}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((s) => (
                  <tr key={s.id} className={table.tr}>
                    <td className={table.td}>
                      <div className="font-medium text-slate-900">{period(s)}</div>
                      <div className="tabular text-[12.5px] text-slate-500">{date(s.period_start)} – {date(s.period_end)}</div>
                    </td>
                    <td className={table.td}>
                      {accountName(s.account)} <span className="tabular text-slate-500">{maskAccount(s.account.account_number)}</span>
                      <div className="font-mono text-[12px] text-slate-400">{s.document_number}</div>
                    </td>
                    <td className={`${table.td} tabular text-right`}>{money(s.opening_balance)}</td>
                    <td className={`${table.td} tabular text-right text-emerald-700`}>{money(s.total_credits)}</td>
                    <td className={`${table.td} tabular text-right`}>{money(s.total_debits)}</td>
                    <td className={`${table.td} tabular text-right font-medium text-slate-900`}>{money(s.closing_balance)}</td>
                    <td className={`${table.td} tabular text-right`}>{s.transaction_count}</td>
                    <td className={`${table.td} text-right`}>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm" icon={<Eye className="h-3.5 w-3.5" />} onClick={() => setPreview(s)} aria-label={`Preview ${period(s)} statement for ${accountName(s.account)}`}>Preview</Button>
                        <Button variant="ghost" size="sm" icon={<Download className="h-3.5 w-3.5" />} loading={downloading === s.id} onClick={() => download(s)} aria-label={`Download ${period(s)} statement for ${accountName(s.account)}`}>PDF</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={!!preview}
        onClose={() => setPreview(null)}
        size="xl"
        title={preview ? `${period(preview)} statement — ${accountName(preview.account)} ${maskAccount(preview.account.account_number)}` : 'Statement preview'}
        footer={
          preview && (
            <>
              <Button variant="secondary" onClick={() => setPreview(null)}>Close</Button>
              <Button icon={<Download className="h-4 w-4" />} loading={downloading === preview.id} onClick={() => download(preview)}>Download PDF</Button>
            </>
          )
        }
      >
        {preview && (
          <iframe
            title={`Statement ${preview.document_number}`}
            src={`/api/v1/documents/${preview.id}/preview`}
            className="h-[70vh] w-full rounded-md border border-slate-200 bg-slate-100"
          />
        )}
      </Modal>
    </div>
  )
}
