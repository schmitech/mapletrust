import { LifeBuoy, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Alert, Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Select, Skeleton, StatusBadge, Textarea, table, useToast } from '../../components/ui'
import { api, errorMessage } from '../../lib/api'
import { dateTime } from '../../lib/format'
import type { Ticket, TicketDetail } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { serverFieldErrors } from './components/shared'

function NewTicketModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const categories = useApi(() => (open ? api.get<string[]>('/support/categories') : Promise.resolve(null)), [open])
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    const e: Record<string, string> = {}
    if (subject.trim().length < 4) e.subject = 'Enter a subject of at least 4 characters.'
    else if (subject.trim().length > 140) e.subject = 'Subject must be 140 characters or fewer.'
    if (!category) e.category = 'Select a category.'
    if (description.trim().length < 10) e.description = 'Describe your request in at least 10 characters.'
    else if (description.trim().length > 4000) e.description = 'Description must be 4,000 characters or fewer.'
    setErrors(e)
    setFormError(null)
    if (Object.keys(e).length) return
    setSaving(true)
    try {
      const t = await api.post<TicketDetail>('/support/tickets', { subject: subject.trim(), category, description: description.trim() })
      toast('success', `Support request ${t.reference} created.`)
      navigate(`/app/support/${t.id}`)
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
      title="New support request"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="new-ticket-form" loading={saving}>Submit request</Button>
        </>
      }
    >
      <form id="new-ticket-form" onSubmit={submit} noValidate className="space-y-4">
        <Alert tone="warning">Never include your password, full card number or one-time codes in a support request.</Alert>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Subject" htmlFor="ticket-subject" required error={errors.subject}>
            <Input id="ticket-subject" maxLength={140} value={subject} invalid={!!errors.subject} onChange={(e) => setSubject(e.target.value)} />
          </Field>
          <Field label="Category" htmlFor="ticket-category" required error={errors.category ?? (categories.error ? 'Categories could not be loaded.' : undefined)}>
            <Select id="ticket-category" value={category} invalid={!!errors.category} disabled={!categories.data} onChange={(e) => setCategory(e.target.value)}>
              <option value="">{categories.loading ? 'Loading…' : 'Select a category'}</option>
              {(categories.data ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Description" htmlFor="ticket-description" required error={errors.description} hint={`${description.length.toLocaleString('en-CA')}/4,000 characters`}>
          <Textarea id="ticket-description" rows={7} maxLength={4000} value={description} invalid={!!errors.description} onChange={(e) => setDescription(e.target.value)} placeholder="Tell us what happened and include any relevant dates or amounts." />
        </Field>
        {formError && <Alert tone="error">{formError}</Alert>}
      </form>
    </Modal>
  )
}

export default function SupportPage() {
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const { data, error, loading, reload } = useApi(() => api.get<Ticket[]>('/support/tickets'), [])
  const open = (data ?? []).filter((t) => t.status !== 'closed' && t.status !== 'resolved').length

  return (
    <div className="space-y-6">
      <PageHeader
        title="Support"
        description="Send a secure message to MapleTrust support and follow up on your requests."
        actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>New request</Button>}
      />
      <Card>
        <CardHeader title="Your support requests" description={data ? `${data.length} total · ${open} open` : undefined} />
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading && !data ? (
          <div className="space-y-3 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-9" />)}</div>
        ) : !data || data.length === 0 ? (
          <EmptyState icon={<LifeBuoy className="h-5 w-5" />} title="No support requests" description="If you need help with your accounts, open a request and our team will respond here." action={<Button size="sm" onClick={() => setCreating(true)}>New request</Button>} />
        ) : (
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Reference</th>
                  <th scope="col" className={table.th}>Subject</th>
                  <th scope="col" className={table.th}>Category</th>
                  <th scope="col" className={table.th}>Status</th>
                  <th scope="col" className={table.th}>Opened</th>
                  <th scope="col" className={table.th}>Last updated</th>
                </tr>
              </thead>
              <tbody>
                {data.map((t) => (
                  <tr key={t.id} className={`${table.tr} cursor-pointer`} onClick={() => navigate(`/app/support/${t.id}`)}>
                    <td className={`${table.td} font-mono text-[13px]`}>{t.reference}</td>
                    <td className={`${table.td} max-w-[420px] truncate`}>
                      <Link to={`/app/support/${t.id}`} className="font-medium text-slate-900 hover:text-navy-700 hover:underline" onClick={(e) => e.stopPropagation()}>{t.subject}</Link>
                    </td>
                    <td className={table.td}>{t.category}</td>
                    <td className={table.td}><StatusBadge status={t.status} /></td>
                    <td className={`${table.td} tabular text-slate-500`}>{dateTime(t.created_at)}</td>
                    <td className={`${table.td} tabular text-slate-500`}>{dateTime(t.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <NewTicketModal open={creating} onClose={() => setCreating(false)} />
    </div>
  )
}
