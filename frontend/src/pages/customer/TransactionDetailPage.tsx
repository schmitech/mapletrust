import { Link, useParams } from 'react-router'
import { Amount, Card, CardBody, CardHeader, DescriptionList, ErrorState, PageHeader, Skeleton } from '../../components/ui'
import { api } from '../../lib/api'
import { dateTime, maskAccount, money, sentenceCase, toNumber } from '../../lib/format'
import type { TransactionDetail } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { ACCOUNT_TYPE_LABEL, BackLink, accountName } from './components/shared'

export default function TransactionDetailPage() {
  const { transactionId = '' } = useParams()
  const { data: t, error, reload } = useApi(() => api.get<TransactionDetail>(`/transactions/${transactionId}`), [transactionId])

  if (error)
    return (
      <div>
        <BackLink to="/app/transactions">Transactions</BackLink>
        <Card><ErrorState message={error} onRetry={reload} /></Card>
      </div>
    )
  if (!t)
    return (
      <div className="max-w-3xl space-y-4" role="status" aria-label="Loading transaction">
        <Skeleton className="h-8 w-80" />
        <Skeleton className="h-96" />
      </div>
    )

  const credit = toNumber(t.amount) > 0
  return (
    <div className="max-w-3xl">
      <BackLink to={`/app/accounts/${t.account.id}`}>{`${accountName(t.account)} ${maskAccount(t.account.account_number)}`}</BackLink>
      <PageHeader title={t.merchant ?? t.description} eyebrow="Transaction details" />
      <Card>
        <CardHeader title={credit ? 'Money in' : 'Money out'} description={dateTime(t.posted_at)} action={<Amount value={t.amount} className="text-2xl font-semibold" />} />
        <CardBody className="py-1">
          <DescriptionList
            items={[
              { label: 'Description', value: t.description },
              ...(t.merchant ? [{ label: 'Merchant', value: t.merchant }] : []),
              { label: 'Category', value: t.category },
              { label: 'Channel', value: sentenceCase(t.channel) },
              {
                label: 'Account',
                value: (
                  <Link to={`/app/accounts/${t.account.id}`} className="font-medium text-navy-700 hover:underline">
                    {accountName(t.account)} ({ACCOUNT_TYPE_LABEL[t.account.account_type]}) {maskAccount(t.account.account_number)}
                  </Link>
                ),
              },
              { label: 'Posted', value: dateTime(t.posted_at) },
              { label: 'Balance after', value: <span className="tabular">{money(t.balance_after)}</span> },
              { label: 'Reference', value: <span className="tabular font-mono text-[13px]">{t.reference}</span> },
              ...(t.transfer_id
                ? [{ label: 'Transfer', value: <Link to={`/app/transfers/${t.transfer_id}`} className="font-medium text-navy-700 hover:underline">View transfer receipt</Link> }]
                : []),
              ...(t.payment_id
                ? [{ label: 'Bill payment', value: <Link to="/app/payments?tab=history" className="font-medium text-navy-700 hover:underline">View payment history</Link> }]
                : []),
            ]}
          />
        </CardBody>
      </Card>
    </div>
  )
}
