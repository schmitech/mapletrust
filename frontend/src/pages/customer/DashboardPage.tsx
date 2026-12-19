import { ArrowLeftRight, Bell, CalendarClock, ChevronRight, CreditCard, FileText, LifeBuoy, Receipt, ReceiptText, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAuth } from '../../auth/AuthContext'
import { Amount, Card, CardBody, CardHeader, EmptyState, ErrorState, Skeleton, StatCard, cx } from '../../components/ui'
import { api } from '../../lib/api'
import { date, dateLong, dateTime, money, moneyCompact, monthLabel, sentenceCase, toNumber } from '../../lib/format'
import type { Dashboard, SpendingMonth } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { AccountCard } from './components/AccountCard'
import { accountName } from './components/shared'

// Restrained palette: navy/emerald family plus neutral greys for the long tail.
const SERIES_COLOURS = ['#0b2545', '#0f7b5f', '#3f6db0', '#7fa7d6', '#16946f', '#94a3b8']
const OTHER = 'Other'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

function SpendingChart({ months }: { months: SpendingMonth[] }) {
  // Keep the five largest categories over the period and group the rest.
  const totals = new Map<string, number>()
  for (const m of months) for (const [c, v] of Object.entries(m.categories)) totals.set(c, (totals.get(c) ?? 0) + toNumber(v))
  const top = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c]) => c)
  const series = totals.size > top.length ? [...top, OTHER] : top
  const rows = months.map((m) => {
    const row: Record<string, string | number> = { month: monthLabel(m.month), total: toNumber(m.total) }
    for (const s of series) row[s] = 0
    for (const [c, v] of Object.entries(m.categories)) {
      const key = top.includes(c) ? c : OTHER
      row[key] = Math.round(((row[key] as number) + toNumber(v)) * 100) / 100
    }
    return row
  })
  const average = months.length ? months.reduce((s, m) => s + toNumber(m.total), 0) / months.length : 0

  return (
    <>
      <p className="mb-3 text-[13px] text-slate-500">
        Average monthly spending <span className="tabular font-semibold text-slate-900">{money(average)}</span>
      </p>
      <div className="h-[300px]" role="img" aria-label={`Monthly spending by category: ${months.map((m) => `${monthLabel(m.month)} ${money(m.total)}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 4, right: 8, left: 4, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
            <YAxis tickLine={false} axisLine={false} width={64} tick={{ fill: '#64748b', fontSize: 12 }} tickFormatter={(v) => moneyCompact(v)} />
            <Tooltip
              cursor={{ fill: '#f1f5f9' }}
              formatter={(value) => money(Number(value))}
              contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 13 }}
            />
            <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
            {series.map((s, i) => (
              <Bar key={s} dataKey={s} stackId="spend" fill={SERIES_COLOURS[i % SERIES_COLOURS.length]} maxBarSize={56} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  )
}

function QuickAction({ to, icon, label, hint }: { to: string; icon: ReactNode; label: string; hint: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3.5 py-3 transition-colors hover:border-navy-200 hover:bg-navy-50/60">
      <span className="rounded-md bg-navy-50 p-2 text-navy-700">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-slate-900">{label}</span>
        <span className="block truncate text-[12.5px] text-slate-500">{hint}</span>
      </span>
      <ChevronRight className="h-4 w-4 text-slate-300" aria-hidden="true" />
    </Link>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading your accounts">
      <Skeleton className="h-8 w-72" />
      <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}</div>
      <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40" />)}</div>
      <Skeleton className="h-80" />
    </div>
  )
}

export default function DashboardPage() {
  const { session } = useAuth()
  const { data, error, loading, reload } = useApi(() => api.get<Dashboard>('/customers/me/dashboard'), [])

  if (loading && !data) return <DashboardSkeleton />
  if (error || !data)
    return (
      <Card>
        <ErrorState message={error ?? 'Your account summary is unavailable.'} onRetry={reload} />
      </Card>
    )

  const accountsById = new Map(data.accounts.map((a) => [a.id, a]))
  const firstName = data.greeting_name || session?.user.first_name || ''

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13px] font-medium text-slate-500">{dateLong(new Date().toISOString())}</p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {greeting()}, {firstName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">Here is a summary of your MapleTrust accounts. Customer since {new Date(`${data.customer_since}T12:00:00`).getFullYear()}.</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Total available in banking accounts" value={money(data.total_available)} hint="Chequing and savings combined" tone="emerald" icon={<Wallet className="h-5 w-5" />} />
        <StatCard label="Credit card balance owing" value={money(data.credit_balance_owing)} hint="Across all credit cards" icon={<CreditCard className="h-5 w-5" />} />
        <StatCard
          label="Unread notifications"
          value={data.unread_notifications}
          hint={<Link to="/app/notifications" className="font-medium text-navy-700 hover:underline">View notifications</Link>}
          tone={data.unread_notifications > 0 ? 'amber' : 'navy'}
          icon={<Bell className="h-5 w-5" />}
        />
      </div>

      <section aria-labelledby="accounts-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="accounts-heading" className="text-[15px] font-semibold text-slate-900">Your accounts</h2>
          <Link to="/app/accounts" className="text-[13px] font-medium text-navy-700 hover:underline">All accounts</Link>
        </div>
        {data.accounts.length === 0 ? (
          <Card><EmptyState title="No accounts" description="You do not have any open accounts." /></Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.accounts.map((a) => <AccountCard key={a.id} account={a} />)}
          </div>
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Monthly spending" description="Purchases and bill payments by category" action={<Link to="/app/transactions?direction=debit" className="text-[13px] font-medium text-navy-700 hover:underline">View debits</Link>} />
            <CardBody>
              {data.monthly_spending.length === 0 ? (
                <EmptyState title="No spending yet" description="Spending will be charted once transactions post to your accounts." />
              ) : (
                <SpendingChart months={data.monthly_spending} />
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Recent transactions" action={<Link to="/app/transactions" className="text-[13px] font-medium text-navy-700 hover:underline">View all</Link>} />
            {data.recent_transactions.length === 0 ? (
              <EmptyState icon={<ReceiptText className="h-5 w-5" />} title="No recent transactions" />
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.recent_transactions.map((t) => {
                  const acct = accountsById.get(t.account_id)
                  return (
                    <li key={t.id}>
                      <Link to={`/app/transactions/${t.id}`} className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-slate-50/80">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">{t.merchant ?? t.description}</p>
                          <p className="text-[12.5px] text-slate-500">
                            {date(t.posted_at)} · {t.category}
                            {acct ? ` · ${accountName(acct)}` : ''}
                          </p>
                        </div>
                        <Amount value={t.amount} className="shrink-0" />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Quick actions" />
            <CardBody className="grid gap-2.5">
              <QuickAction to="/app/transfers" icon={<ArrowLeftRight className="h-4 w-4" />} label="Transfer funds" hint="Between your MapleTrust accounts" />
              <QuickAction to="/app/payments" icon={<Receipt className="h-4 w-4" />} label="Pay a bill" hint="Pay now or schedule a payment" />
              <QuickAction to="/app/documents" icon={<FileText className="h-4 w-4" />} label="View statements" hint="Monthly account statements" />
              <QuickAction to="/app/support" icon={<LifeBuoy className="h-4 w-4" />} label="Contact support" hint="Open or follow up on a request" />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Upcoming payments" action={<Link to="/app/payments?tab=scheduled" className="text-[13px] font-medium text-navy-700 hover:underline">Manage</Link>} />
            {data.scheduled_payments.length === 0 ? (
              <EmptyState icon={<CalendarClock className="h-5 w-5" />} title="No scheduled payments" action={<Link to="/app/payments" className="text-[13px] font-medium text-navy-700 hover:underline">Schedule a payment</Link>} />
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.scheduled_payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{p.payee_nickname || p.payee_name}</p>
                      <p className="text-[12.5px] text-slate-500">
                        {date(p.scheduled_date)}
                        {p.frequency !== 'once' ? ` · ${sentenceCase(p.frequency)}` : ''}
                      </p>
                    </div>
                    <span className="tabular shrink-0 text-sm font-medium text-slate-900">{money(p.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Notifications" action={<Link to="/app/notifications" className="text-[13px] font-medium text-navy-700 hover:underline">View all</Link>} />
            {data.notifications.length === 0 ? (
              <EmptyState icon={<Bell className="h-5 w-5" />} title="You're all caught up" />
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.notifications.map((n) => (
                  <li key={n.id} className="flex gap-3 px-5 py-3">
                    <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read_at ? 'bg-transparent' : 'bg-emerald-600')} aria-hidden="true" />
                    <div className="min-w-0">
                      <p className={cx('text-sm', n.read_at ? 'text-slate-700' : 'font-semibold text-slate-900')}>
                        {n.title}
                        {!n.read_at && <span className="sr-only"> (unread)</span>}
                      </p>
                      <p className="line-clamp-2 text-[12.5px] text-slate-500">{n.body}</p>
                      <p className="mt-0.5 text-[12px] text-slate-400">{dateTime(n.created_at)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
