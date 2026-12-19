import { KeyRound, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, PageHeader, PageLoader, cx, table } from '../../components/ui'
import { api } from '../../lib/api'
import { date, dateTime } from '../../lib/format'
import type { Activity, DailyActivity } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { Mono, THead } from './components/shared'

const RANGES = [7, 14, 30] as const
const C = { navy: '#2a5594', emerald: '#16946f', amber: '#d97706', failed: '#c2410c' }
const shortDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })
const axis = { stroke: '#94a3b8', fontSize: 12, tickLine: false, axisLine: false } as const

function ActivityTable({ rows }: { rows: DailyActivity[] }) {
  return (
    <details className="border-t border-slate-100 px-5 py-3 text-sm">
      <summary className="cursor-pointer text-[13px] font-medium text-navy-700">Show data table</summary>
      <div className={cx(table.wrap, 'mt-3')}>
        <table className={table.table}>
          <THead columns={['Date', '>Sign-ins', '>Failed sign-ins', '>Transfers', '>Bill payments', '>New tickets']} />
          <tbody>
            {[...rows].reverse().map((d) => (
              <tr key={d.date} className={table.tr}>
                <td className={cx(table.td, 'tabular')}>{date(d.date)}</td>
                {[d.logins, d.failed_logins, d.transfers, d.payments, d.tickets].map((v, i) => (
                  <td key={i} className={cx(table.td, 'tabular text-right')}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

export default function AdminActivityPage() {
  const [days, setDays] = useState<number>(14)
  const { data, error, loading, reload } = useApi(() => api.get<Activity>('/admin/activity', { days }), [days])

  const header = (
    <PageHeader
      eyebrow="Oversight"
      title="Application activity"
      description="Live sessions and daily usage across online banking and the staff portal."
      actions={
        <>
          <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 shadow-sm" role="group" aria-label="Date range">
            {RANGES.map((r) => (
              <button key={r} type="button" aria-pressed={days === r} onClick={() => setDays(r)}
                className={cx('rounded-md px-3 py-1 text-[13px] font-medium', days === r ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-50')}>
                {r} days
              </button>
            ))}
          </div>
          <Button variant="secondary" size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} loading={loading && !!data} onClick={reload}>Refresh</Button>
        </>
      }
    />
  )

  if (error && !data) return <>{header}<Card><ErrorState message={error} onRetry={reload} /></Card></>
  if (!data) return <>{header}<PageLoader label="Loading activity…" /></>

  const chartData = data.daily.map((d) => ({ ...d, label: shortDay(d.date) }))
  const totals = data.daily.reduce((s, d) => ({ logins: s.logins + d.logins, failed: s.failed + d.failed_logins, transfers: s.transfers + d.transfers, payments: s.payments + d.payments, tickets: s.tickets + d.tickets }), { logins: 0, failed: 0, transfers: 0, payments: 0, tickets: 0 })

  return (
    <>
      {header}
      <div className={cx('grid gap-6 xl:grid-cols-2', loading && 'opacity-70')}>
        <Card>
          <CardHeader title="Sign-in activity" description={`${totals.logins} successful · ${totals.failed} failed in the last ${days} days`} />
          <CardBody>
            <div className="h-64" role="img" aria-label={`Daily successful and failed sign-ins over the last ${days} days`}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#eef2f6" vertical={false} />
                  <XAxis dataKey="label" {...axis} minTickGap={16} />
                  <YAxis {...axis} allowDecimals={false} />
                  <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 13 }} />
                  <Legend iconType="plainline" wrapperStyle={{ fontSize: 13 }} />
                  <Line type="linear" dataKey="logins" name="Successful sign-ins" stroke={C.navy} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                  <Line type="linear" dataKey="failed_logins" name="Failed sign-ins" stroke={C.failed} strokeWidth={2} strokeDasharray="5 3" dot={false} activeDot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Banking activity" description={`${totals.transfers} transfers · ${totals.payments} bill payments · ${totals.tickets} new tickets`} />
          <CardBody>
            <div className="h-64" role="img" aria-label={`Daily transfers, bill payments and new support tickets over the last ${days} days`}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }} barGap={2}>
                  <CartesianGrid stroke="#eef2f6" vertical={false} />
                  <XAxis dataKey="label" {...axis} minTickGap={16} />
                  <YAxis {...axis} allowDecimals={false} />
                  <Tooltip cursor={{ fill: '#f1f5f9' }} contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 13 }} />
                  <Legend iconType="square" wrapperStyle={{ fontSize: 13 }} />
                  <Bar dataKey="transfers" name="Transfers" fill={C.navy} radius={[3, 3, 0, 0]} />
                  <Bar dataKey="payments" name="Bill payments" fill={C.emerald} radius={[3, 3, 0, 0]} />
                  <Bar dataKey="tickets" name="New tickets" fill={C.amber} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardBody>
        </Card>
      </div>
      <Card className="mt-6">
        <ActivityTable rows={data.daily} />
      </Card>

      <Card className="mt-6">
        <CardHeader title="Active sessions" description={`${data.active_sessions.length} signed-in session${data.active_sessions.length === 1 ? '' : 's'} that have not expired`} />
        {data.active_sessions.length === 0 ? (
          <EmptyState icon={<KeyRound className="h-5 w-5" />} title="No active sessions" description="Sessions appear here while customers or staff are signed in." />
        ) : (
          <div className={table.wrap}>
            <table className={table.table}>
              <THead columns={['User', 'Role', 'Signed in', 'Last activity', 'Idle expiry', 'IP address', 'Session ID']} />
              <tbody>
                {data.active_sessions.map((s) => (
                  <tr key={s.id} className={table.tr}>
                    <td className={cx(table.td, 'font-medium text-slate-900')}>{s.email}</td>
                    <td className={table.td}><Badge tone={s.role === 'admin' ? 'navy' : 'neutral'}>{s.role === 'admin' ? 'Staff' : 'Customer'}</Badge></td>
                    <td className={cx(table.td, 'tabular text-slate-600')}>{dateTime(s.created_at)}</td>
                    <td className={cx(table.td, 'tabular text-slate-600')}>{dateTime(s.last_seen_at)}</td>
                    <td className={cx(table.td, 'tabular text-slate-600')}>{dateTime(s.idle_expires_at)}</td>
                    <td className={cx(table.td, 'tabular')}>{s.ip_address ?? '—'}</td>
                    <td className={table.td}><Mono value={s.id} length={8} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
