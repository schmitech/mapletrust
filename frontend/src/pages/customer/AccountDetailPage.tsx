import { ArrowLeftRight, FileText } from 'lucide-react'
import { useNavigate, useParams } from 'react-router'
import { Button, Card, CardBody, CardHeader, DescriptionList, ErrorState, PageHeader, Skeleton, StatusBadge } from '../../components/ui'
import { api } from '../../lib/api'
import { dateLong, money, toNumber } from '../../lib/format'
import type { Account } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { TransactionHistory } from './components/TransactionHistory'
import { ACCOUNT_TYPE_LABEL, BackLink, accountName, balanceOwing } from './components/shared'

function Figure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <p className="text-[12.5px] font-medium text-slate-500">{label}</p>
      <p className="tabular mt-0.5 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
      {hint && <p className="mt-0.5 text-[12.5px] text-slate-500">{hint}</p>}
    </div>
  )
}

export default function AccountDetailPage() {
  const { accountId = '' } = useParams()
  const navigate = useNavigate()
  const account = useApi(() => api.get<Account>(`/accounts/${accountId}`), [accountId])

  if (account.error)
    return (
      <div>
        <BackLink to="/app/accounts">All accounts</BackLink>
        <Card><ErrorState message={account.error} onRetry={account.reload} /></Card>
      </div>
    )
  if (!account.data)
    return (
      <div className="space-y-4" role="status" aria-label="Loading account">
        <Skeleton className="h-8 w-80" />
        <Skeleton className="h-40" />
        <Skeleton className="h-96" />
      </div>
    )

  const a = account.data
  const credit = a.account_type === 'credit'
  const rate = a.interest_rate ? `${toNumber(a.interest_rate).toFixed(2)}%` : '—'

  return (
    <div className="space-y-6">
      <div>
        <BackLink to="/app/accounts">All accounts</BackLink>
        <PageHeader
          title={accountName(a)}
          eyebrow={`${ACCOUNT_TYPE_LABEL[a.account_type]} account`}
          description={<span className="tabular">Account {a.account_number}</span>}
          actions={
            <>
              <Button variant="secondary" icon={<FileText className="h-4 w-4" />} onClick={() => navigate(`/app/documents?account=${a.id}`)}>Statements</Button>
              {credit ? (
                <Button icon={<ArrowLeftRight className="h-4 w-4" />} onClick={() => navigate(`/app/transfers?to=${a.id}`)}>Make a payment</Button>
              ) : (
                <Button icon={<ArrowLeftRight className="h-4 w-4" />} onClick={() => navigate(`/app/transfers?from=${a.id}`)}>Transfer from this account</Button>
              )}
            </>
          }
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Balances" action={<StatusBadge status={a.status} />} />
          <CardBody className="grid gap-6 py-5 sm:grid-cols-3">
            {credit ? (
              <>
                <Figure label="Balance owing" value={money(balanceOwing(a))} />
                <Figure label="Available credit" value={money(a.available_balance)} />
                <Figure label="Credit limit" value={money(a.credit_limit)} />
              </>
            ) : (
              <>
                <Figure label="Available balance" value={money(a.available_balance)} />
                <Figure label="Current balance" value={money(a.balance)} hint="Includes all posted transactions" />
                <Figure label="Interest rate" value={rate} hint={toNumber(a.interest_rate) > 0 ? 'Annual rate' : undefined} />
              </>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Account information" />
          <CardBody className="py-1">
            <DescriptionList
              items={[
                { label: 'Product', value: a.product_name },
                { label: 'Account number', value: <span className="tabular">{a.account_number}</span> },
                { label: 'Currency', value: a.currency },
                ...(credit ? [{ label: 'Interest rate', value: rate }] : []),
                { label: 'Opened', value: dateLong(a.opened_on) },
              ]}
            />
          </CardBody>
        </Card>
      </div>

      <TransactionHistory accountId={a.id} accounts={[a]} />
    </div>
  )
}
