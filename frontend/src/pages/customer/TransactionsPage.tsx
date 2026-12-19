import { Card, ErrorState, PageHeader, PageLoader } from '../../components/ui'
import { api } from '../../lib/api'
import type { Account } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { TransactionHistory } from './components/TransactionHistory'

export default function TransactionsPage() {
  const accounts = useApi(() => api.get<Account[]>('/accounts'), [])
  return (
    <div>
      <PageHeader title="Transactions" description="Search posted transactions across all of your accounts." />
      {accounts.error ? (
        <Card><ErrorState message={accounts.error} onRetry={accounts.reload} /></Card>
      ) : !accounts.data ? (
        <PageLoader />
      ) : (
        <TransactionHistory accounts={accounts.data} />
      )}
    </div>
  )
}
