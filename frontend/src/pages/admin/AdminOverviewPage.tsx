import { Activity, ArrowRightLeft, ArrowUpRight, ClipboardList, CreditCard, Inbox, KeyRound, LifeBuoy, PiggyBank, RefreshCw, ShieldAlert, ShieldCheck, Users, Wallet } from 'lucide-react'
import { Link } from 'react-router'
import { Button, Card, CardBody, CardHeader, EmptyState, ErrorState, PageHeader, PageLoader, StatCard } from '../../components/ui'
import { useAuth } from '../../auth/AuthContext'
import { api } from '../../lib/api'
import { money, moneyCompact, sentenceCase } from '../../lib/format'
import type { AdminOverview } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { TransactionTable } from './components/TransactionTable'
import { TICKET_STATUSES } from './components/shared'

const n = (v: number) => v.toLocaleString('en-CA')

const quickLinks = [
  { to: '/admin/customers', label: 'Find a customer', icon: Users },
  { to: '/admin/accounts?status=frozen', label: 'Frozen accounts', icon: Wallet },
  { to: '/admin/transactions?min_amount=5000', label: 'Large transactions', icon: ArrowRightLeft },
  { to: '/admin/support?status=open', label: 'Open support tickets', icon: LifeBuoy },
  { to: '/admin/contact-messages', label: 'Contact requests', icon: Inbox },
  { to: '/admin/auth-events?success=false', label: 'Failed sign-ins', icon: ShieldAlert },
  { to: '/admin/audit-logs', label: 'Audit logs', icon: ClipboardList },
  { to: '/admin/activity', label: 'Application activity', icon: Activity },
]

export default function AdminOverviewPage() {
  const { session } = useAuth()
  const { data, error, loading, reload } = useApi(() => api.get<AdminOverview>('/admin/overview'))

  const header = (
    <PageHeader
      eyebrow="Administration"
      title="Operations overview"
      description={`Signed in as ${session?.user.display_name ?? 'administrator'}. Figures are live from the MapleTrust core ledger.`}
      actions={<Button variant="secondary" size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} loading={loading && !!data} onClick={reload}>Refresh</Button>}
    />
  )

  if (error && !data) return <>{header}<Card><ErrorState message={error} onRetry={reload} /></Card></>
  if (!data) return <>{header}<PageLoader label="Loading overview…" /></>

  const accountTypes = Object.entries(data.accounts_by_type).sort((a, b) => b[1] - a[1])
  const accountsTotal = accountTypes.reduce((s, [, c]) => s + c, 0)
  const ticketsTotal = Object.values(data.tickets_by_status).reduce((s, c) => s + c, 0)

  return (
    <>
      {header}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Customers" value={n(data.customers_total)} icon={<Users className="h-5 w-5" />}
          hint={<>{n(data.customers_active)} active · <span className={data.customers_suspended ? 'font-medium text-red-700' : ''}>{n(data.customers_suspended)} suspended</span></>} />
        <StatCard label="Total deposits" value={moneyCompact(data.total_deposits)} tone="emerald" icon={<PiggyBank className="h-5 w-5" />}
          hint={`${money(data.total_deposits)} across chequing and savings`} />
        <StatCard label="Credit balances owing" value={moneyCompact(data.total_credit_owing)} tone="amber" icon={<CreditCard className="h-5 w-5" />}
          hint={money(data.total_credit_owing)} />
        <StatCard label="Open support tickets" value={n(data.open_tickets)} icon={<LifeBuoy className="h-5 w-5" />}
          hint={`${n(data.tickets_by_status.awaiting_customer ?? 0)} awaiting customer reply`} />
        <StatCard label="Sign-ins (24 h)" value={n(data.logins_24h)} tone="emerald" icon={<ShieldCheck className="h-5 w-5" />}
          hint="Successful customer and staff sign-ins" />
        <StatCard label="Failed sign-ins (24 h)" value={n(data.failed_logins_24h)} tone={data.failed_logins_24h > 0 ? 'red' : 'navy'} icon={<ShieldAlert className="h-5 w-5" />}
          hint={<Link to="/admin/auth-events?success=false" className="text-navy-700 hover:underline">Review authentication history</Link>} />
        <StatCard label="Active sessions" value={n(data.active_sessions)} icon={<KeyRound className="h-5 w-5" />}
          hint={<Link to="/admin/activity" className="text-navy-700 hover:underline">View session list</Link>} />
        <StatCard label="Transfers (24 h)" value={n(data.transfers_24h)} icon={<ArrowRightLeft className="h-5 w-5" />}
          hint={`${money(data.transfer_volume_24h)} moved · ${n(data.transactions_24h)} transactions posted`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Accounts by type" description={`${n(accountsTotal)} accounts · ${n(data.accounts_frozen)} frozen`}
            action={<Link to="/admin/accounts" className="text-[13px] font-medium text-navy-700 hover:underline">Manage</Link>} />
          <CardBody>
            {accountsTotal === 0 ? (
              <EmptyState title="No accounts yet" />
            ) : (
              <ul className="space-y-4">
                {accountTypes.map(([type, count]) => (
                  <li key={type}>
                    <Link to={`/admin/accounts?account_type=${type}`} className="group block">
                      <div className="flex items-baseline justify-between text-sm">
                        <span className="font-medium text-slate-800 group-hover:text-navy-800 group-hover:underline">{sentenceCase(type)}</span>
                        <span className="tabular text-slate-600">{n(count)} <span className="text-slate-400">· {Math.round((count / accountsTotal) * 100)}%</span></span>
                      </div>
                      <div className="mt-1.5 h-2 rounded-full bg-slate-100">
                        <div className="h-2 rounded-full bg-navy-600" style={{ width: `${(count / accountsTotal) * 100}%` }} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Support tickets by status" description={`${n(ticketsTotal)} tickets in total`}
            action={<Link to="/admin/support" className="text-[13px] font-medium text-navy-700 hover:underline">Open queue</Link>} />
          <CardBody>
            {ticketsTotal === 0 ? (
              <EmptyState title="No support tickets" />
            ) : (
              <ul className="space-y-3">
                {TICKET_STATUSES.map((status) => {
                  const count = data.tickets_by_status[status] ?? 0
                  return (
                    <li key={status}>
                      <Link to={`/admin/support?status=${status}`} className="group grid grid-cols-[9rem_1fr_2.5rem] items-center gap-3 text-sm">
                        <span className="font-medium text-slate-800 group-hover:text-navy-800 group-hover:underline">{sentenceCase(status)}</span>
                        <span className="h-2 rounded-full bg-slate-100">
                          <span className="block h-2 rounded-full bg-emerald-600" style={{ width: `${(count / ticketsTotal) * 100}%` }} />
                        </span>
                        <span className="tabular text-right text-slate-600">{n(count)}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Quick links" />
          <CardBody className="py-2">
            <ul className="divide-y divide-slate-100">
              {quickLinks.map(({ to, label, icon: Icon }) => (
                <li key={to}>
                  <Link to={to} className="group flex items-center gap-3 py-2.5 text-sm font-medium text-slate-700 hover:text-navy-800">
                    <Icon className="h-4 w-4 text-slate-400 group-hover:text-navy-700" aria-hidden="true" />
                    <span className="flex-1">{label}</span>
                    <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-navy-700" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Recent transactions" description="Latest postings across all customers. Amounts of $5,000 or more are highlighted."
          action={<Link to="/admin/transactions" className="text-[13px] font-medium text-navy-700 hover:underline">Transaction monitoring</Link>} />
        {data.recent_transactions.length === 0 ? (
          <EmptyState icon={<ArrowRightLeft className="h-5 w-5" />} title="No transactions posted yet" />
        ) : (
          <TransactionTable rows={data.recent_transactions} />
        )}
      </Card>
    </>
  )
}
