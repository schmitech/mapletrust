import { CheckCircle2, Printer } from 'lucide-react'
import { useNavigate, useParams } from 'react-router'
import { Logo } from '../../components/Logo'
import { Button, Card, CardBody, CardHeader, DescriptionList, ErrorState, Skeleton, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { dateTime, maskAccount, money } from '../../lib/format'
import type { Account, AccountSummary, Transfer } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { ACCOUNT_TYPE_LABEL, BackLink, accountName, balanceOwing } from './components/shared'

// Hide the application chrome when printing the receipt.
const PRINT_CSS = '@media print { aside, header { display: none !important; } main { max-width: none !important; padding: 0 !important; } body { background: #fff !important; } }'

const label = (a: AccountSummary) => `${accountName(a)} (${ACCOUNT_TYPE_LABEL[a.account_type]}) ${maskAccount(a.account_number)}`

export default function TransferReceiptPage() {
  const { transferId = '' } = useParams()
  const navigate = useNavigate()
  const transfer = useApi(() => api.get<Transfer>(`/transfers/${transferId}`), [transferId])
  const accounts = useApi(() => api.get<Account[]>('/accounts'), [transferId])

  if (transfer.error)
    return (
      <div>
        <BackLink to="/app/transfers">Transfers</BackLink>
        <Card><ErrorState message={transfer.error} onRetry={transfer.reload} /></Card>
      </div>
    )
  if (!transfer.data)
    return (
      <div className="max-w-3xl space-y-4" role="status" aria-label="Loading receipt">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-96" />
      </div>
    )

  const t = transfer.data
  const updated = (accounts.data ?? []).filter((a) => a.id === t.from_account_id || a.id === t.to_account_id)

  return (
    <div className="max-w-3xl space-y-6">
      <style>{PRINT_CSS}</style>
      <BackLink to="/app/transfers">Transfers</BackLink>

      <Card>
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
          <Logo />
          <div className="text-right">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-500">Transfer receipt</p>
            <p className="font-mono text-sm text-slate-900">{t.reference}</p>
          </div>
        </div>
        <div className="flex flex-col items-center px-6 py-8 text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-600" aria-hidden="true" />
          <p className="mt-3 text-sm text-slate-600">You transferred</p>
          <p className="tabular text-3xl font-semibold tracking-tight text-slate-900">{money(t.amount)}</p>
          <p className="mt-1 text-[13px] text-slate-500">{dateTime(t.created_at)}</p>
        </div>
        <CardBody className="border-t border-slate-100 px-6 py-2">
          <DescriptionList
            items={[
              { label: 'Reference number', value: <span className="font-mono text-[13px]">{t.reference}</span> },
              { label: 'Status', value: <StatusBadge status={t.status} /> },
              { label: 'From', value: label(t.from_account) },
              { label: 'To', value: label(t.to_account) },
              { label: 'Amount', value: <span className="tabular font-semibold">{money(t.amount)}</span> },
              { label: 'Description', value: t.description || '—' },
              { label: 'Date and time', value: dateTime(t.created_at) },
            ]}
          />
        </CardBody>
        <p className="border-t border-slate-100 px-6 py-3 text-[12px] text-slate-500">
          MapleTrust Financial demonstration environment. All data is synthetic; no real funds were moved.
        </p>
      </Card>

      {updated.length > 0 && (
        <Card className="print:hidden">
          <CardHeader title="Updated balances" />
          <ul className="divide-y divide-slate-100">
            {updated.map((a) => (
              <li key={a.id} className="flex items-center justify-between px-5 py-3 text-sm">
                <span className="text-slate-700">{accountName(a)} <span className="tabular text-slate-500">{maskAccount(a.account_number)}</span></span>
                <span className="tabular font-medium text-slate-900">
                  {a.account_type === 'credit' ? `${money(balanceOwing(a))} owing` : `${money(a.available_balance)} available`}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="flex flex-wrap justify-end gap-2 print:hidden">
        <Button variant="secondary" onClick={() => navigate('/app/accounts')}>View accounts</Button>
        <Button variant="secondary" onClick={() => navigate('/app/transfers')}>Make another transfer</Button>
        <Button icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>Print receipt</Button>
      </div>
    </div>
  )
}
