import { ArrowLeftRight, Landmark } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Button, Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from '../../components/ui'
import { api } from '../../lib/api'
import { money, toNumber } from '../../lib/format'
import type { Account } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { AccountCard } from './components/AccountCard'
import { balanceOwing } from './components/shared'

export default function AccountsPage() {
  const navigate = useNavigate()
  const { data, error, loading, reload } = useApi(() => api.get<Account[]>('/accounts'), [])

  const banking = (data ?? []).filter((a) => a.account_type !== 'credit')
  const credit = (data ?? []).filter((a) => a.account_type === 'credit')
  const deposits = banking.reduce((s, a) => s + toNumber(a.balance), 0)
  const owing = credit.reduce((s, a) => s + balanceOwing(a), 0)
  const availableCredit = credit.reduce((s, a) => s + toNumber(a.available_balance), 0)

  return (
    <div>
      <PageHeader
        title="Accounts"
        description="Balances and details for all of your MapleTrust accounts."
        actions={
          <Button icon={<ArrowLeftRight className="h-4 w-4" />} onClick={() => navigate('/app/transfers')}>Transfer funds</Button>
        }
      />
      {error ? (
        <Card><ErrorState message={error} onRetry={reload} /></Card>
      ) : loading && !data ? (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}</div>
          <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40" />)}</div>
        </div>
      ) : !data || data.length === 0 ? (
        <Card><EmptyState icon={<Landmark className="h-5 w-5" />} title="No accounts" description="You do not have any open accounts with MapleTrust." /></Card>
      ) : (
        <div className="space-y-8">
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard label="Total deposits" value={money(deposits)} hint={`${banking.length} banking account${banking.length === 1 ? '' : 's'}`} tone="emerald" />
            <StatCard label="Credit card balance owing" value={money(owing)} hint={`${credit.length} credit card${credit.length === 1 ? '' : 's'}`} />
            <StatCard label="Available credit" value={money(availableCredit)} hint="Remaining on your credit limits" />
          </div>
          {banking.length > 0 && (
            <section aria-labelledby="banking-heading">
              <h2 id="banking-heading" className="mb-3 text-[15px] font-semibold text-slate-900">Banking</h2>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{banking.map((a) => <AccountCard key={a.id} account={a} />)}</div>
            </section>
          )}
          {credit.length > 0 && (
            <section aria-labelledby="credit-heading">
              <h2 id="credit-heading" className="mb-3 text-[15px] font-semibold text-slate-900">Credit cards</h2>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{credit.map((a) => <AccountCard key={a.id} account={a} />)}</div>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
