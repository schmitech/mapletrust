import { Building2, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Alert, Button, Card, CardHeader, ConfirmDialog, EmptyState, ErrorState, Field, Input, Modal, Skeleton, cx, table, useToast } from '../../../components/ui'
import { api, errorMessage } from '../../../lib/api'
import { date } from '../../../lib/format'
import type { CustomerPayee, PayeeDirectoryEntry } from '../../../lib/types'
import { useApi } from '../../../lib/useApi'
import { serverFieldErrors } from './shared'

function AddPayeeModal({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (p: CustomerPayee) => void }) {
  const [q, setQ] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<PayeeDirectoryEntry | null>(null)
  const [reference, setReference] = useState('')
  const [nickname, setNickname] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    if (!open) {
      setQ('')
      setSelected(null)
      setReference('')
      setNickname('')
      setErrors({})
      setFormError(null)
    }
  }, [open])

  const directory = useApi(() => (open ? api.get<PayeeDirectoryEntry[]>('/payees/directory', { q: query }) : Promise.resolve([])), [open, query])

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    const e: Record<string, string> = {}
    if (!selected) e.payee_id = 'Select a payee from the directory.'
    const ref = reference.replace(/\s/g, '')
    if (selected) {
      if (!/^\d+$/.test(ref) || ref.length !== selected.account_number_length)
        e.account_reference = `Enter the ${selected.account_number_length}-digit account number (digits only).`
    }
    if (nickname.length > 60) e.nickname = 'Nickname must be 60 characters or fewer.'
    setErrors(e)
    setFormError(null)
    if (Object.keys(e).length || !selected) return
    setSaving(true)
    try {
      const p = await api.post<CustomerPayee>('/payees', { payee_id: selected.id, account_reference: ref, nickname: nickname.trim() || null })
      onAdded(p)
    } catch (err) {
      const fe = serverFieldErrors(err)
      if (Object.keys(fe).length) setErrors(fe)
      else setFormError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={saving ? () => {} : onClose}
      title="Add a payee"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="add-payee-form" loading={saving}>Add payee</Button>
        </>
      }
    >
      <form id="add-payee-form" onSubmit={submit} noValidate className="space-y-4">
        <Field label="Search the payee directory" htmlFor="payee-search" error={errors.payee_id}>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <Input id="payee-search" type="search" className="pl-9" placeholder="e.g. Hydro, Wireless, Tax" value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} />
          </div>
        </Field>
        <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200" role="radiogroup" aria-label="Payee directory">
          {directory.error ? (
            <ErrorState message={directory.error} onRetry={directory.reload} />
          ) : directory.loading && !directory.data?.length ? (
            <div className="space-y-2 p-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>
          ) : !directory.data?.length ? (
            <p className="px-4 py-6 text-center text-[13px] text-slate-500">No payees match “{query}”.</p>
          ) : (
            directory.data.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={selected?.id === p.id}
                onClick={() => {
                  setSelected(p)
                  setErrors((x) => ({ ...x, payee_id: '' }))
                }}
                className={cx(
                  'flex w-full items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5 text-left text-sm last:border-b-0',
                  selected?.id === p.id ? 'bg-navy-50' : 'hover:bg-slate-50',
                )}
              >
                <span>
                  <span className="block font-medium text-slate-900">{p.name}</span>
                  <span className="block text-[12.5px] text-slate-500">{p.category}</span>
                </span>
                <span className={cx('h-4 w-4 shrink-0 rounded-full border-2', selected?.id === p.id ? 'border-navy-800 bg-navy-800 ring-2 ring-inset ring-white' : 'border-slate-300')} aria-hidden="true" />
              </button>
            ))
          )}
        </div>
        {selected && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`${selected.name} account number`} htmlFor="payee-ref" required error={errors.account_reference} hint={`${selected.account_number_hint} (${selected.account_number_length} digits)`}>
              <Input
                id="payee-ref"
                inputMode="numeric"
                autoComplete="off"
                className="tabular"
                maxLength={selected.account_number_length + 4}
                value={reference}
                invalid={!!errors.account_reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </Field>
            <Field label="Nickname (optional)" htmlFor="payee-nick" error={errors.nickname}>
              <Input id="payee-nick" maxLength={60} value={nickname} invalid={!!errors.nickname} onChange={(e) => setNickname(e.target.value)} placeholder="e.g. Home hydro" />
            </Field>
          </div>
        )}
        {formError && <Alert tone="error">{formError}</Alert>}
      </form>
    </Modal>
  )
}

function RenameModal({ payee, onClose, onSaved }: { payee: CustomerPayee | null; onClose: () => void; onSaved: (p: CustomerPayee) => void }) {
  const [nickname, setNickname] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    setNickname(payee?.nickname ?? '')
    setError(null)
  }, [payee])

  const save = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!payee) return
    if (nickname.length > 60) return setError('Nickname must be 60 characters or fewer.')
    setSaving(true)
    try {
      onSaved(await api.patch<CustomerPayee>(`/payees/${payee.id}`, { nickname: nickname.trim() || null }))
    } catch (err) {
      setError(serverFieldErrors(err).nickname ?? errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={!!payee}
      onClose={saving ? () => {} : onClose}
      title="Rename payee"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="rename-payee-form" loading={saving}>Save nickname</Button>
        </>
      }
    >
      <form id="rename-payee-form" onSubmit={save} noValidate>
        <Field label="Nickname" htmlFor="rename-nick" error={error ?? undefined} hint={`Shown instead of “${payee?.payee.name}”. Leave blank to use the payee name.`}>
          <Input id="rename-nick" maxLength={60} value={nickname} invalid={!!error} onChange={(e) => setNickname(e.target.value)} />
        </Field>
      </form>
    </Modal>
  )
}

export function PayeesTab() {
  const toast = useToast()
  const { data, error, loading, reload } = useApi(() => api.get<CustomerPayee[]>('/payees'), [])
  const [adding, setAdding] = useState(false)
  const [renaming, setRenaming] = useState<CustomerPayee | null>(null)
  const [removing, setRemoving] = useState<CustomerPayee | null>(null)
  const [removeBusy, setRemoveBusy] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)

  const remove = async () => {
    if (!removing) return
    setRemoveBusy(true)
    setRemoveError(null)
    try {
      await api.del(`/payees/${removing.id}`)
      toast('success', `${removing.nickname || removing.payee.name} was removed from your payees.`)
      setRemoving(null)
      void reload()
    } catch (err) {
      setRemoveError(errorMessage(err))
    } finally {
      setRemoveBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader title="Your payees" description="Billers you can pay from your chequing or savings accounts" action={<Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setAdding(true)}>Add payee</Button>} />
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="space-y-3 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-9" />)}</div>
      ) : !data || data.length === 0 ? (
        <EmptyState icon={<Building2 className="h-5 w-5" />} title="No payees yet" description="Add a biller from the MapleTrust payee directory to start paying bills." action={<Button size="sm" onClick={() => setAdding(true)}>Add payee</Button>} />
      ) : (
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col" className={table.th}>Payee</th>
                <th scope="col" className={table.th}>Nickname</th>
                <th scope="col" className={table.th}>Category</th>
                <th scope="col" className={table.th}>Account</th>
                <th scope="col" className={table.th}>Added</th>
                <th scope="col" className={`${table.th} text-right`}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id} className={table.tr}>
                  <td className={`${table.td} font-medium text-slate-900`}>{p.payee.name}</td>
                  <td className={table.td}>{p.nickname || <span className="text-slate-400">—</span>}</td>
                  <td className={table.td}>{p.payee.category}</td>
                  <td className={`${table.td} tabular`}>{p.account_reference_masked}</td>
                  <td className={`${table.td} tabular text-slate-500`}>{date(p.created_at)}</td>
                  <td className={`${table.td} text-right`}>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="sm" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setRenaming(p)} aria-label={`Rename ${p.payee.name}`}>Rename</Button>
                      <Button variant="ghost" size="sm" className="text-red-700 hover:bg-red-50" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => { setRemoveError(null); setRemoving(p) }} aria-label={`Remove ${p.payee.name}`}>Remove</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AddPayeeModal
        open={adding}
        onClose={() => setAdding(false)}
        onAdded={(p) => {
          setAdding(false)
          toast('success', `${p.nickname || p.payee.name} was added to your payees.`)
          void reload()
        }}
      />
      <RenameModal
        payee={renaming}
        onClose={() => setRenaming(null)}
        onSaved={() => {
          setRenaming(null)
          toast('success', 'Payee nickname updated.')
          void reload()
        }}
      />
      <ConfirmDialog
        open={!!removing}
        title="Remove payee"
        tone="danger"
        confirmLabel="Remove payee"
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
        loading={removeBusy}
        error={removeError}
      >
        <p>
          Remove <strong>{removing?.nickname || removing?.payee.name}</strong> ({removing?.account_reference_masked}) from your payees? Your payment history is kept.
        </p>
      </ConfirmDialog>
    </Card>
  )
}
