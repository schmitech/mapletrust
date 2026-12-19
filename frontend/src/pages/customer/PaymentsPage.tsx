import { CalendarClock, History, Receipt, Send } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import {
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  ConfirmDialog,
  DescriptionList,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
  StatusBadge,
  Tabs,
  table,
  useToast,
} from '../../components/ui'
import { api, errorMessage } from '../../lib/api'
import { date, dateLong, maskAccount, money, sentenceCase, todayIso, toNumber } from '../../lib/format'
import type { Account, CustomerPayee, Page, Payment, PaymentFrequency, PaymentStatus } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { PayeesTab } from './components/PayeesTab'
import { accountName, accountOption, amountError, serverFieldErrors } from './components/shared'

type Tab = 'pay' | 'scheduled' | 'history' | 'payees'
const TABS: { value: Tab; label: string }[] = [
  { value: 'pay', label: 'Pay a bill' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'history', label: 'History' },
  { value: 'payees', label: 'Payees' },
]
const FREQUENCY_LABEL: Record<PaymentFrequency, string> = { once: 'One time', weekly: 'Weekly', biweekly: 'Every two weeks', monthly: 'Monthly' }

const addDaysIso = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const payeeLabel = (p: CustomerPayee) => `${p.nickname || p.payee.name} (${p.account_reference_masked})`

// ------------------------------------------------------------- Pay a bill
type PayErrors = Partial<Record<'payee_id' | 'from_account_id' | 'amount' | 'payment_date' | 'frequency' | 'end_date' | 'memo', string>>

function PayBillForm({ goToPayees }: { goToPayees: () => void }) {
  const toast = useToast()
  const accounts = useApi(() => api.get<Account[]>('/accounts'), [])
  const payees = useApi(() => api.get<CustomerPayee[]>('/payees'), [])
  const today = todayIso()
  const maxDate = addDaysIso(today, 365)

  const [payeeId, setPayeeId] = useState('')
  const [fromId, setFromId] = useState('')
  const [amount, setAmount] = useState('')
  const [paymentDate, setPaymentDate] = useState(today)
  const [frequency, setFrequency] = useState<PaymentFrequency>('once')
  const [endDate, setEndDate] = useState('')
  const [memo, setMemo] = useState('')
  const [errors, setErrors] = useState<PayErrors>({})
  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [result, setResult] = useState<Payment | null>(null)

  if (accounts.error || payees.error)
    return <ErrorState message={(accounts.error || payees.error) as string} onRetry={() => { void accounts.reload(); void payees.reload() }} />
  if (!accounts.data || !payees.data) return <div className="space-y-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>

  const sources = accounts.data.filter((a) => a.account_type !== 'credit' && a.status === 'active')
  if (payees.data.length === 0)
    return <EmptyState icon={<Receipt className="h-5 w-5" />} title="Add a payee to get started" description="Bills can be paid to payees you have saved from the MapleTrust payee directory." action={<Button size="sm" onClick={goToPayees}>Add a payee</Button>} />
  if (sources.length === 0)
    return <EmptyState icon={<Receipt className="h-5 w-5" />} title="No eligible accounts" description="Bill payments can be made from an active chequing or savings account." />

  const from = sources.find((a) => a.id === fromId)
  const payee = payees.data.find((p) => p.id === payeeId)
  const payNow = paymentDate === today

  const validate = (): PayErrors => {
    const e: PayErrors = {}
    if (!payee) e.payee_id = 'Select a payee.'
    if (!from) e.from_account_id = 'Select the account to pay from.'
    const amtErr = amountError(amount, payNow && from ? toNumber(from.available_balance) : undefined, from ? `Amount exceeds the available balance of ${money(from.available_balance)}.` : undefined)
    if (amtErr) e.amount = amtErr
    if (!paymentDate) e.payment_date = 'Choose a payment date.'
    else if (paymentDate < today) e.payment_date = 'The payment date cannot be in the past.'
    else if (paymentDate > maxDate) e.payment_date = 'Payments can be scheduled up to one year in advance.'
    if (frequency !== 'once' && endDate && endDate < paymentDate) e.end_date = 'The end date must be on or after the first payment date.'
    if (memo.length > 140) e.memo = 'Memo must be 140 characters or fewer.'
    return e
  }

  const onSubmit = (ev: FormEvent) => {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length === 0) {
      setSubmitError(null)
      setConfirming(true)
    }
  }

  const confirm = async () => {
    setSubmitting(true)
    setSubmitError(null)
    try {
      const p = await api.post<Payment>('/payments', {
        from_account_id: fromId,
        payee_id: payeeId,
        amount: parseFloat(amount).toFixed(2),
        payment_date: paymentDate,
        frequency,
        end_date: frequency !== 'once' && endDate ? endDate : null,
        memo: memo.trim() || null,
      })
      setConfirming(false)
      setResult(p)
      toast('success', p.status === 'completed' ? `Payment of ${money(p.amount)} to ${p.payee_nickname || p.payee_name} completed.` : `Payment scheduled for ${dateLong(p.scheduled_date)}.`)
      setAmount('')
      setMemo('')
      setEndDate('')
      setFrequency('once')
      setPaymentDate(today)
      void accounts.reload()
    } catch (err) {
      const fe = serverFieldErrors(err)
      if (Object.keys(fe).length) {
        setErrors(fe)
        setConfirming(false)
      } else setSubmitError(errorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {result && (
        <Alert tone="success" title={result.status === 'completed' ? 'Payment sent' : 'Payment scheduled'}>
          {money(result.amount)} to {result.payee_nickname || result.payee_name}
          {result.status === 'completed' ? ' was paid today' : ` on ${dateLong(result.scheduled_date)}`}. Reference <span className="font-mono">{result.reference}</span>.
        </Alert>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Payee" htmlFor="pay-payee" required error={errors.payee_id}>
          <Select id="pay-payee" value={payeeId} invalid={!!errors.payee_id} onChange={(e) => setPayeeId(e.target.value)}>
            <option value="">Select a payee</option>
            {payees.data.map((p) => <option key={p.id} value={p.id}>{payeeLabel(p)}</option>)}
          </Select>
        </Field>
        <Field label="From account" htmlFor="pay-from" required error={errors.from_account_id}>
          <Select id="pay-from" value={fromId} invalid={!!errors.from_account_id} onChange={(e) => setFromId(e.target.value)}>
            <option value="">Select an account</option>
            {sources.map((a) => <option key={a.id} value={a.id}>{accountOption(a)}</option>)}
          </Select>
        </Field>
        <Field label="Amount (CAD)" htmlFor="pay-amount" required error={errors.amount} hint={from ? `Available: ${money(from.available_balance)}` : undefined}>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">$</span>
            <Input id="pay-amount" inputMode="decimal" autoComplete="off" className="tabular pl-7" placeholder="0.00" value={amount} invalid={!!errors.amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
        </Field>
        <Field label="Payment date" htmlFor="pay-date" required error={errors.payment_date} hint={payNow ? 'Today — paid immediately' : 'Scheduled; processed on this date'}>
          <Input id="pay-date" type="date" min={today} max={maxDate} value={paymentDate} invalid={!!errors.payment_date} onChange={(e) => setPaymentDate(e.target.value)} />
        </Field>
        <Field label="Frequency" htmlFor="pay-frequency" required error={errors.frequency}>
          <Select id="pay-frequency" value={frequency} onChange={(e) => setFrequency(e.target.value as PaymentFrequency)}>
            {(Object.keys(FREQUENCY_LABEL) as PaymentFrequency[]).map((f) => <option key={f} value={f}>{FREQUENCY_LABEL[f]}</option>)}
          </Select>
        </Field>
        {frequency !== 'once' && (
          <Field label="End date (optional)" htmlFor="pay-end" error={errors.end_date} hint="Leave blank to continue until cancelled">
            <Input id="pay-end" type="date" min={paymentDate || today} value={endDate} invalid={!!errors.end_date} onChange={(e) => setEndDate(e.target.value)} />
          </Field>
        )}
        <div className="md:col-span-2">
          <Field label="Memo (optional)" htmlFor="pay-memo" error={errors.memo} hint={`${memo.length}/140 characters`}>
            <Input id="pay-memo" maxLength={140} value={memo} invalid={!!errors.memo} onChange={(e) => setMemo(e.target.value)} placeholder="e.g. December invoice" />
          </Field>
        </div>
      </div>
      <div className="flex justify-end">
        <Button type="submit" icon={<Send className="h-4 w-4" />}>Review payment</Button>
      </div>

      <ConfirmDialog
        open={confirming}
        title={payNow ? 'Confirm bill payment' : 'Confirm scheduled payment'}
        confirmLabel={payNow ? 'Pay now' : 'Schedule payment'}
        onConfirm={confirm}
        onCancel={() => setConfirming(false)}
        loading={submitting}
        error={submitError}
      >
        <p>{payNow ? 'This payment will be withdrawn from your account immediately.' : 'This payment will be processed on the date shown. You can cancel it any time before then.'}</p>
        {payee && from && (
          <DescriptionList
            items={[
              { label: 'Payee', value: payeeLabel(payee) },
              { label: 'From', value: `${accountName(from)} ${maskAccount(from.account_number)}` },
              { label: 'Amount', value: <span className="tabular font-semibold">{money(amount)}</span> },
              { label: 'Date', value: payNow ? 'Today' : dateLong(paymentDate) },
              { label: 'Frequency', value: FREQUENCY_LABEL[frequency] },
              ...(frequency !== 'once' ? [{ label: 'End date', value: endDate ? dateLong(endDate) : 'Until cancelled' }] : []),
              ...(memo.trim() ? [{ label: 'Memo', value: memo.trim() }] : []),
            ]}
          />
        )}
      </ConfirmDialog>
    </form>
  )
}

// ------------------------------------------------------- Payment listings
function PaymentsTable({ mode }: { mode: 'scheduled' | 'history' }) {
  const toast = useToast()
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<Exclude<PaymentStatus, 'scheduled'>>('completed')
  const [cancelling, setCancelling] = useState<Payment | null>(null)
  const [busy, setBusy] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)

  const queryStatus = mode === 'scheduled' ? 'scheduled' : status
  const { data, error, loading, reload } = useApi(
    () => api.get<Page<Payment>>('/payments', { status: queryStatus, page, page_size: 15 }),
    [queryStatus, page],
  )
  const items = data?.items ?? []

  const cancel = async () => {
    if (!cancelling) return
    setBusy(true)
    setCancelError(null)
    try {
      await api.post(`/payments/${cancelling.id}/cancel`)
      toast('success', `Scheduled payment to ${cancelling.payee_nickname || cancelling.payee_name} cancelled.`)
      setCancelling(null)
      void reload()
    } catch (err) {
      setCancelError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader
        title={mode === 'scheduled' ? 'Scheduled payments' : 'Payment history'}
        description={mode === 'scheduled' ? 'Upcoming one-time and recurring payments' : 'Completed, cancelled and failed payments'}
        action={
          mode === 'history' && (
            <div className="flex items-center gap-2">
              <label htmlFor="history-status" className="text-[13px] text-slate-600">Status</label>
              <Select id="history-status" className="h-8 w-40 text-[13px]" value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setPage(1) }}>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
                <option value="failed">Failed</option>
              </Select>
            </div>
          )
        }
      />
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="space-y-3 p-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-9" />)}</div>
      ) : items.length === 0 ? (
        mode === 'scheduled' ? (
          <EmptyState icon={<CalendarClock className="h-5 w-5" />} title="No scheduled payments" description="Payments you schedule for a future date will appear here." />
        ) : (
          <EmptyState icon={<History className="h-5 w-5" />} title="No payments found" description={`You have no ${status} bill payments.`} />
        )
      ) : (
        <>
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>{mode === 'scheduled' ? 'Next payment' : 'Date'}</th>
                  <th scope="col" className={table.th}>Payee</th>
                  <th scope="col" className={table.th}>From</th>
                  <th scope="col" className={table.th}>Frequency</th>
                  <th scope="col" className={`${table.th} text-right`}>Amount</th>
                  <th scope="col" className={table.th}>Status</th>
                  <th scope="col" className={table.th}>Reference</th>
                  {mode === 'scheduled' && <th scope="col" className={table.th}><span className="sr-only">Actions</span></th>}
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.id} className={table.tr}>
                    <td className={`${table.td} tabular`}>{date(p.scheduled_date)}</td>
                    <td className={table.td}>
                      <div className="font-medium text-slate-900">{p.payee_nickname || p.payee_name}</div>
                      {p.memo && <div className="max-w-[260px] truncate text-[12.5px] text-slate-500">{p.memo}</div>}
                    </td>
                    <td className={table.td}>{accountName(p.from_account)} <span className="tabular text-slate-500">{maskAccount(p.from_account.account_number)}</span></td>
                    <td className={table.td}>
                      {FREQUENCY_LABEL[p.frequency] ?? sentenceCase(p.frequency)}
                      {p.frequency !== 'once' && mode === 'scheduled' && <div className="text-[12.5px] text-slate-500">{p.end_date ? `Until ${date(p.end_date)}` : 'Until cancelled'}</div>}
                    </td>
                    <td className={`${table.td} tabular text-right font-medium text-slate-900`}>{money(p.amount)}</td>
                    <td className={table.td}>
                      <StatusBadge status={p.status} />
                      {p.failure_reason && <div className="mt-1 max-w-[220px] whitespace-normal text-[12px] text-red-700">{p.failure_reason}</div>}
                    </td>
                    <td className={`${table.td} font-mono text-[12.5px] text-slate-500`}>{p.reference}</td>
                    {mode === 'scheduled' && (
                      <td className={`${table.td} text-right`}>
                        <Button variant="ghost" size="sm" className="text-red-700 hover:bg-red-50" onClick={() => { setCancelError(null); setCancelling(p) }}>Cancel</Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onChange={setPage} />}
        </>
      )}

      <ConfirmDialog
        open={!!cancelling}
        title="Cancel scheduled payment"
        tone="danger"
        confirmLabel="Cancel payment"
        onConfirm={cancel}
        onCancel={() => setCancelling(null)}
        loading={busy}
        error={cancelError}
      >
        {cancelling && (
          <>
            <p>
              Cancel the {cancelling.frequency === 'once' ? '' : `${FREQUENCY_LABEL[cancelling.frequency].toLowerCase()} `}payment of{' '}
              <strong>{money(cancelling.amount)}</strong> to <strong>{cancelling.payee_nickname || cancelling.payee_name}</strong> scheduled for {dateLong(cancelling.scheduled_date)}?
            </p>
            {cancelling.frequency !== 'once' && <p className="text-slate-500">All future occurrences of this recurring payment will be cancelled.</p>}
          </>
        )}
      </ConfirmDialog>
    </Card>
  )
}

export default function PaymentsPage() {
  const [params, setParams] = useSearchParams()
  const tab = (TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'pay') as Tab
  const setTab = (t: Tab) => setParams(t === 'pay' ? {} : { tab: t }, { replace: true })

  return (
    <div className="space-y-6">
      <PageHeader title="Bill payments" description="Pay bills now or schedule one-time and recurring payments to your payees." />
      <Tabs items={TABS} value={tab} onChange={setTab} />
      {tab === 'pay' && (
        <div className="grid gap-6 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader title="Pay a bill" description="Payments dated today are processed immediately" />
            <CardBody>
              <PayBillForm goToPayees={() => setTab('payees')} />
            </CardBody>
          </Card>
          <div className="space-y-4">
            <Alert tone="info" title="How bill payments work">
              Bill payments are made from chequing or savings accounts. Future-dated and recurring payments can be scheduled up to one year in advance and cancelled from the Scheduled tab before they are processed.
            </Alert>
          </div>
        </div>
      )}
      {tab === 'scheduled' && <PaymentsTable mode="scheduled" />}
      {tab === 'history' && <PaymentsTable mode="history" />}
      {tab === 'payees' && <PayeesTab />}
    </div>
  )
}
