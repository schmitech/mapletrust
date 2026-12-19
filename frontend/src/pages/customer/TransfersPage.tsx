import { ArrowLeftRight, ArrowRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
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
  table,
  useToast,
} from '../../components/ui'
import { api, errorMessage } from '../../lib/api'
import { date, maskAccount, money, toNumber } from '../../lib/format'
import type { Account, Page, Transfer } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { accountName, accountOption, amountError, balanceOwing, serverFieldErrors } from './components/shared'

type Errors = Partial<Record<'from_account_id' | 'to_account_id' | 'amount' | 'description', string>>

function TransferForm({ accounts, onSubmitted }: { accounts: Account[]; onSubmitted: (t: Transfer) => void }) {
  const [params] = useSearchParams()
  const sources = accounts.filter((a) => a.account_type !== 'credit' && a.status === 'active')
  const initialFrom = sources.some((a) => a.id === params.get('from')) ? params.get('from')! : ''
  const initialTo = accounts.some((a) => a.id === params.get('to') && a.id !== initialFrom) ? params.get('to')! : ''
  const [fromId, setFromId] = useState(initialFrom)
  const [toId, setToId] = useState(initialTo)
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const from = accounts.find((a) => a.id === fromId)
  const to = accounts.find((a) => a.id === toId)
  const destinations = accounts.filter((a) => a.id !== fromId && a.status === 'active')

  const validate = (): Errors => {
    const e: Errors = {}
    if (!from) e.from_account_id = 'Select the account to transfer from.'
    if (!to) e.to_account_id = 'Select the account to transfer to.'
    else if (to.id === fromId) e.to_account_id = 'Choose a different account.'
    let amtErr = amountError(amount, from ? toNumber(from.available_balance) : undefined, from ? `Amount exceeds the available balance of ${money(from.available_balance)}.` : undefined)
    if (!amtErr && to?.account_type === 'credit' && parseFloat(amount) > balanceOwing(to)) {
      amtErr = `A credit card payment cannot exceed the balance owing of ${money(balanceOwing(to))}.`
    }
    if (amtErr) e.amount = amtErr
    if (description.length > 140) e.description = 'Description must be 140 characters or fewer.'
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
      const t = await api.post<Transfer>('/transfers', {
        from_account_id: fromId,
        to_account_id: toId,
        amount: parseFloat(amount).toFixed(2),
        description: description.trim() || null,
      })
      onSubmitted(t)
    } catch (err) {
      const fe = serverFieldErrors(err)
      if (Object.keys(fe).length) {
        setErrors(fe)
        setConfirming(false)
      } else {
        setSubmitError(errorMessage(err))
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (sources.length === 0) {
    return <EmptyState icon={<ArrowLeftRight className="h-5 w-5" />} title="No eligible accounts" description="Transfers can be made from an active chequing or savings account." />
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <Field label="From account" htmlFor="tr-from" required error={errors.from_account_id}>
        <Select id="tr-from" value={fromId} invalid={!!errors.from_account_id} onChange={(e) => {
          setFromId(e.target.value)
          if (e.target.value === toId) setToId('')
        }}>
          <option value="">Select an account</option>
          {sources.map((a) => <option key={a.id} value={a.id}>{accountOption(a)}</option>)}
        </Select>
      </Field>
      <Field label="To account" htmlFor="tr-to" required error={errors.to_account_id} hint={to?.account_type === 'credit' ? `Balance owing: ${money(balanceOwing(to))}` : undefined}>
        <Select id="tr-to" value={toId} invalid={!!errors.to_account_id} onChange={(e) => setToId(e.target.value)}>
          <option value="">Select an account</option>
          {destinations.map((a) => <option key={a.id} value={a.id}>{accountOption(a)}</option>)}
        </Select>
      </Field>
      <Field label="Amount (CAD)" htmlFor="tr-amount" required error={errors.amount} hint={from ? `Available to transfer: ${money(from.available_balance)}` : 'Up to $100,000.00 per transfer'}>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">$</span>
          <Input id="tr-amount" inputMode="decimal" autoComplete="off" className="tabular pl-7" placeholder="0.00" value={amount} invalid={!!errors.amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
      </Field>
      <Field label="Description (optional)" htmlFor="tr-desc" error={errors.description} hint={`${description.length}/140 characters`}>
        <Input id="tr-desc" maxLength={140} value={description} invalid={!!errors.description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Monthly savings" />
      </Field>
      <div className="flex justify-end pt-1">
        <Button type="submit" icon={<ArrowRight className="h-4 w-4" />}>Review transfer</Button>
      </div>

      <ConfirmDialog
        open={confirming}
        title="Confirm transfer"
        confirmLabel={`Transfer ${amount && !errors.amount ? money(amount) : ''}`.trim()}
        onConfirm={confirm}
        onCancel={() => setConfirming(false)}
        loading={submitting}
        error={submitError}
      >
        <p>Please review the details below. Transfers between your accounts are processed immediately.</p>
        {from && to && (
          <DescriptionList
            items={[
              { label: 'From', value: `${accountName(from)} ${maskAccount(from.account_number)}` },
              { label: 'To', value: `${accountName(to)} ${maskAccount(to.account_number)}` },
              { label: 'Amount', value: <span className="tabular font-semibold">{money(amount)}</span> },
              { label: 'Description', value: description.trim() || '—' },
              { label: 'Date', value: 'Today, processed immediately' },
            ]}
          />
        )}
      </ConfirmDialog>
    </form>
  )
}

function TransferHistory() {
  const navigate = useNavigate()
  const [page, setPage] = useState(1)
  const { data, error, loading, reload } = useApi(() => api.get<Page<Transfer>>('/transfers', { page, page_size: 10 }), [page])

  return (
    <Card>
      <CardHeader title="Transfer history" description="Transfers between your MapleTrust accounts" />
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="space-y-3 p-5">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-9" />)}</div>
      ) : !data || data.items.length === 0 ? (
        <EmptyState icon={<ArrowLeftRight className="h-5 w-5" />} title="No transfers yet" description="Transfers you make will be listed here with their receipts." />
      ) : (
        <>
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Date</th>
                  <th scope="col" className={table.th}>From</th>
                  <th scope="col" className={table.th}>To</th>
                  <th scope="col" className={`${table.th} text-right`}>Amount</th>
                  <th scope="col" className={table.th}>Reference</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((t) => (
                  <tr key={t.id} className={`${table.tr} cursor-pointer`} onClick={() => navigate(`/app/transfers/${t.id}`)}>
                    <td className={`${table.td} tabular text-slate-500`}>{date(t.created_at)}</td>
                    <td className={table.td}>{accountName(t.from_account)} <span className="tabular text-slate-500">{maskAccount(t.from_account.account_number)}</span></td>
                    <td className={table.td}>{accountName(t.to_account)} <span className="tabular text-slate-500">{maskAccount(t.to_account.account_number)}</span></td>
                    <td className={`${table.td} tabular text-right font-medium text-slate-900`}>{money(t.amount)}</td>
                    <td className={table.td}>
                      <Link to={`/app/transfers/${t.id}`} className="font-mono text-[13px] text-navy-700 hover:underline" onClick={(e) => e.stopPropagation()}>{t.reference}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onChange={setPage} />
        </>
      )}
    </Card>
  )
}

export default function TransfersPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const accounts = useApi(() => api.get<Account[]>('/accounts'), [])

  return (
    <div className="space-y-6">
      <PageHeader title="Transfers" description="Move money between your own MapleTrust accounts or pay down your credit card." />
      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-2">
          <CardHeader title="New transfer" />
          <CardBody>
            {accounts.error ? (
              <ErrorState message={accounts.error} onRetry={accounts.reload} />
            ) : !accounts.data ? (
              <div className="space-y-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
            ) : (
              <TransferForm
                accounts={accounts.data}
                onSubmitted={(t) => {
                  toast('success', `Transfer of ${money(t.amount)} completed.`)
                  navigate(`/app/transfers/${t.id}`)
                }}
              />
            )}
          </CardBody>
        </Card>
        <div className="space-y-4 xl:col-span-3">
          <Alert tone="info" title="About transfers">
            Transfers between your accounts are completed immediately. Transfers from credit cards are not supported, and credit card payments cannot exceed the balance owing.
          </Alert>
          <TransferHistory />
        </div>
      </div>
    </div>
  )
}
