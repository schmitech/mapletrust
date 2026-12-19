import { ArrowLeft, Ban, CheckCircle2, LifeBuoy, Lock, LockOpen, ShieldCheck, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Alert, Badge, Button, Card, CardBody, CardHeader, ConfirmDialog, DescriptionList, EmptyState, ErrorState, PageHeader, PageLoader, StatusBadge, cx, table, useToast } from '../../components/ui'
import { api, errorMessage } from '../../lib/api'
import { date, dateLong, dateTime, money, sentenceCase } from '../../lib/format'
import type { AdminCustomerDetail, AdminCustomerRow } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { AccountStatusButton } from './components/AccountStatusButton'
import { ReasonDialog } from './components/ReasonDialog'
import { EventTypeBadge, Mono, SuccessBadge, THead } from './components/shared'

export default function AdminCustomerDetailPage() {
  const { customerId = '' } = useParams()
  const toast = useToast()
  const { data: c, error, loading, reload, setData } = useApi(() => api.get<AdminCustomerDetail>(`/admin/customers/${customerId}`), [customerId])
  const [statusOpen, setStatusOpen] = useState(false)
  const [unlockOpen, setUnlockOpen] = useState(false)
  const [unlocking, setUnlocking] = useState(false)
  const [unlockError, setUnlockError] = useState<string | null>(null)

  const back = (
    <Link to="/admin/customers" className="inline-flex items-center gap-1 hover:text-navy-800">
      <ArrowLeft className="h-3.5 w-3.5" /> Customers
    </Link>
  )

  if (error && !c) return <><PageHeader eyebrow={back} title="Customer" /><Card><ErrorState message={error} onRetry={reload} /></Card></>
  if (!c) return <><PageHeader eyebrow={back} title="Customer" /><PageLoader label="Loading customer…" /></>

  const suspended = c.status === 'suspended'
  const applyRow = (row: AdminCustomerRow) => setData({ ...c, ...row })

  const unlock = async () => {
    setUnlocking(true)
    setUnlockError(null)
    try {
      applyRow(await api.post<AdminCustomerRow>(`/admin/customers/${c.id}/unlock`))
      setUnlockOpen(false)
      toast('success', `${c.full_name}'s sign-in lockout was cleared.`)
      void reload()
    } catch (err) {
      setUnlockError(errorMessage(err))
    } finally {
      setUnlocking(false)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={back}
        title={c.full_name}
        description={<span className="inline-flex flex-wrap items-center gap-2">Customer {c.customer_number} · {c.email} <StatusBadge status={c.status} />{c.locked && <Badge tone="amber"><Lock className="mr-1 h-3 w-3" />Sign-in locked</Badge>}</span>}
        actions={
          <>
            {c.locked && (
              <Button variant="secondary" icon={<LockOpen className="h-4 w-4" />} onClick={() => { setUnlockError(null); setUnlockOpen(true) }}>
                Unlock sign-in
              </Button>
            )}
            {suspended ? (
              <Button variant="success" icon={<CheckCircle2 className="h-4 w-4" />} onClick={() => setStatusOpen(true)}>Reactivate customer</Button>
            ) : (
              <Button variant="danger" icon={<Ban className="h-4 w-4" />} onClick={() => setStatusOpen(true)}>Suspend customer</Button>
            )}
          </>
        }
      />

      {suspended && (
        <div className="mb-6">
          <Alert tone="error" title="Customer suspended">This customer cannot sign in to online banking until the profile is reactivated.</Alert>
        </div>
      )}
      {c.locked && (
        <div className="mb-6">
          <Alert tone="warning" title="Sign-in temporarily locked">
            Locked after {c.failed_login_count} failed sign-in attempts{c.locked_until ? ` until ${dateTime(c.locked_until)}` : ''}. Verify the customer's identity before unlocking.
          </Alert>
        </div>
      )}

      <div className={cx('grid gap-6 lg:grid-cols-3', loading && 'opacity-80')}>
        <Card>
          <CardHeader title="Profile" />
          <CardBody className="py-1">
            <DescriptionList
              items={[
                { label: 'Name', value: `${c.first_name} ${c.last_name}` },
                { label: 'Email', value: c.email },
                { label: 'Phone', value: c.phone },
                { label: 'Date of birth', value: dateLong(c.date_of_birth) },
                { label: 'Address', value: <>{c.address_line1}{c.address_line2 && <>, {c.address_line2}</>}<br />{c.city}, {c.province} {c.postal_code}</> },
                { label: 'Customer since', value: dateLong(c.customer_since) },
                { label: 'Last sign-in', value: c.last_login_at ? dateTime(c.last_login_at) : 'Never' },
                { label: 'Failed sign-ins', value: <span className={cx('tabular', c.failed_login_count > 0 && 'font-medium text-red-700')}>{c.failed_login_count}</span> },
              ]}
            />
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Accounts" description={`${c.account_count} accounts · ${money(c.total_deposits)} in deposits`} />
          {c.accounts.length === 0 ? (
            <EmptyState icon={<Wallet className="h-5 w-5" />} title="No accounts on file" />
          ) : (
            <div className={table.wrap}>
              <table className={table.table}>
                <THead columns={['Account', 'Status', '>Balance', '>Available', 'Opened', '']} />
                <tbody>
                  {c.accounts.map((a) => (
                    <tr key={a.id} className={table.tr}>
                      <td className={table.td}>
                        <div className="font-medium text-slate-900">{a.product_name}</div>
                        <div className="text-[12.5px] text-slate-500"><span className="tabular">{a.account_number}</span> · {sentenceCase(a.account_type)}{a.nickname && ` · “${a.nickname}”`}</div>
                      </td>
                      <td className={table.td}><StatusBadge status={a.status} /></td>
                      <td className={cx(table.td, 'tabular text-right font-medium text-slate-900')}>{money(a.balance)}</td>
                      <td className={cx(table.td, 'tabular text-right')}>{money(a.available_balance)}</td>
                      <td className={cx(table.td, 'tabular text-slate-600')}>{date(a.opened_on)}</td>
                      <td className={cx(table.td, 'text-right')}>
                        <AccountStatusButton account={a} onChanged={(row) => setData({ ...c, accounts: c.accounts.map((x) => (x.id === row.id ? { ...x, status: row.status } : x)) })} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6">
        <Card>
          <CardHeader title="Support tickets" description="Most recently updated first" />
          {c.tickets.length === 0 ? (
            <EmptyState icon={<LifeBuoy className="h-5 w-5" />} title="No support tickets" description="This customer has not contacted support through online banking." />
          ) : (
            <div className={table.wrap}>
              <table className={table.table}>
                <THead columns={['Reference', 'Subject', 'Status', 'Priority', 'Updated']} />
                <tbody>
                  {c.tickets.map((t) => (
                    <tr key={t.id} className={table.tr}>
                      <td className={table.td}><Link to={`/admin/support/${t.id}`} className="font-medium text-navy-800 hover:underline">{t.reference}</Link></td>
                      <td className={cx(table.td, 'max-w-[260px] truncate')} title={t.subject}>{t.subject}</td>
                      <td className={table.td}><StatusBadge status={t.status} /></td>
                      <td className={table.td}><StatusBadge status={t.priority} /></td>
                      <td className={cx(table.td, 'tabular text-slate-600')}>{date(t.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Recent authentication events" description="Last 15 events for this customer's sign-in"
            action={<Link to={`/admin/auth-events?q=${encodeURIComponent(c.email)}`} className="text-[13px] font-medium text-navy-700 hover:underline">Full history</Link>} />
          {c.recent_auth_events.length === 0 ? (
            <EmptyState icon={<ShieldCheck className="h-5 w-5" />} title="No authentication events yet" description="Sign-ins, sign-outs and failed attempts for this customer will appear here." />
          ) : (
            <div className={table.wrap}>
              <table className={table.table}>
                <THead columns={['Time', 'Event', 'Result', 'IP address', 'Correlation ID']} />
                <tbody>
                  {c.recent_auth_events.map((e) => (
                    <tr key={e.id} className={table.tr}>
                      <td className={cx(table.td, 'tabular text-slate-600')}>{dateTime(e.created_at)}</td>
                      <td className={table.td}><EventTypeBadge type={e.event_type} /></td>
                      <td className={table.td}><SuccessBadge success={e.success} />{e.reason && <span className="ml-1.5 text-[12px] text-slate-500">{sentenceCase(e.reason)}</span>}</td>
                      <td className={cx(table.td, 'tabular')}>{e.ip_address ?? '—'}</td>
                      <td className={table.td}><Mono value={e.correlation_id} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <ReasonDialog
        open={statusOpen}
        title={suspended ? 'Reactivate customer' : 'Suspend customer'}
        confirmLabel={suspended ? 'Reactivate customer' : 'Suspend customer'}
        tone={suspended ? 'success' : 'danger'}
        onCancel={() => setStatusOpen(false)}
        onSubmit={async (reason) => {
          const row = await api.patch<AdminCustomerRow>(`/admin/customers/${c.id}/status`, { status: suspended ? 'active' : 'suspended', reason })
          setStatusOpen(false)
          applyRow(row)
          toast('success', suspended ? `${c.full_name} has been reactivated.` : `${c.full_name} has been suspended and signed out.`)
          void reload()
        }}
      >
        {suspended ? (
          <p>Reactivating <strong>{c.full_name}</strong> restores online banking access and clears any sign-in lockout.</p>
        ) : (
          <p>Suspending <strong>{c.full_name}</strong> blocks online banking sign-in and immediately ends all of the customer's active sessions.</p>
        )}
      </ReasonDialog>

      <ConfirmDialog
        open={unlockOpen}
        title="Unlock sign-in"
        confirmLabel="Unlock sign-in"
        loading={unlocking}
        error={unlockError}
        onCancel={() => setUnlockOpen(false)}
        onConfirm={unlock}
      >
        <p>This clears the lockout and resets the failed sign-in counter for <strong>{c.full_name}</strong>. Confirm the customer's identity before continuing.</p>
      </ConfirmDialog>
    </>
  )
}
