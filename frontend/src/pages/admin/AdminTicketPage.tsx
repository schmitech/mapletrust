import { ArrowLeft, Send, UserCheck } from 'lucide-react'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { useAuth } from '../../auth/AuthContext'
import { Badge, Button, Card, CardBody, CardHeader, ConfirmDialog, DescriptionList, EmptyState, ErrorState, Field, PageHeader, PageLoader, Select, StatusBadge, Textarea, cx, useToast } from '../../components/ui'
import { ApiError, api, errorMessage } from '../../lib/api'
import { dateTime, sentenceCase } from '../../lib/format'
import type { AdminTicketDetail, TicketMessage } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { PRIORITIES, TICKET_STATUSES } from './components/shared'

const MAX_BODY = 4000

export default function AdminTicketPage() {
  const { ticketId = '' } = useParams()
  const { session } = useAuth()
  const toast = useToast()
  const { data: t, error, reload, setData } = useApi(() => api.get<AdminTicketDetail>(`/admin/support/tickets/${ticketId}`), [ticketId])

  const replyId = useId()
  const replyStatusId = useId()
  const [body, setBody] = useState('')
  const [replyStatus, setReplyStatus] = useState('')
  const [bodyError, setBodyError] = useState<string>()
  const [sending, setSending] = useState(false)

  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [saving, setSaving] = useState<'update' | 'assign' | null>(null)
  const [confirmClose, setConfirmClose] = useState(false)
  const [updateError, setUpdateError] = useState<string | null>(null)

  useEffect(() => {
    if (t) {
      setStatus(t.status)
      setPriority(t.priority)
    }
  }, [t])

  const back = (
    <Link to="/admin/support" className="inline-flex items-center gap-1 hover:text-navy-800">
      <ArrowLeft className="h-3.5 w-3.5" /> Support tickets
    </Link>
  )
  if (error && !t) return <><PageHeader eyebrow={back} title="Support ticket" /><Card><ErrorState message={error} onRetry={reload} /></Card></>
  if (!t) return <><PageHeader eyebrow={back} title="Support ticket" /><PageLoader label="Loading ticket…" /></>

  const assignedToMe = !!session && t.assigned_to === session.user.display_name
  const dirty = status !== t.status || priority !== t.priority

  const sendReply = async (e: FormEvent) => {
    e.preventDefault()
    const text = body.trim()
    if (!text) return setBodyError('Enter a reply before sending.')
    if (text.length > MAX_BODY) return setBodyError(`Keep the reply to ${MAX_BODY.toLocaleString('en-CA')} characters or fewer.`)
    setBodyError(undefined)
    setSending(true)
    try {
      const msg = await api.post<TicketMessage>(`/admin/support/tickets/${t.id}/messages`, { body: text, ...(replyStatus ? { status: replyStatus } : {}) })
      setData({ ...t, messages: [...t.messages, msg], status: (replyStatus || 'awaiting_customer') as AdminTicketDetail['status'] })
      setBody('')
      setReplyStatus('')
      toast('success', `Reply sent to ${t.customer_name}.`)
      void reload()
    } catch (err) {
      const fe = err instanceof ApiError ? err.fieldErrors().body : undefined
      if (fe) setBodyError(fe)
      else toast('error', errorMessage(err))
    } finally {
      setSending(false)
    }
  }

  const update = async (patch: Record<string, unknown>, kind: 'update' | 'assign', message: string) => {
    setSaving(kind)
    setUpdateError(null)
    try {
      setData(await api.patch<AdminTicketDetail>(`/admin/support/tickets/${t.id}`, patch))
      setConfirmClose(false)
      toast('success', message)
    } catch (err) {
      setUpdateError(errorMessage(err))
    } finally {
      setSaving(null)
    }
  }

  const saveChanges = () => {
    const patch: Record<string, string> = {}
    if (status !== t.status) patch.status = status
    if (priority !== t.priority) patch.priority = priority
    return update(patch, 'update', `Ticket ${t.reference} updated.`)
  }

  return (
    <>
      <PageHeader
        eyebrow={back}
        title={t.subject}
        description={<span className="inline-flex flex-wrap items-center gap-2"><span className="tabular">{t.reference}</span> · {sentenceCase(t.category)} <StatusBadge status={t.status} /><StatusBadge status={t.priority} /></span>}
        actions={
          !assignedToMe && (
            <Button variant="secondary" icon={<UserCheck className="h-4 w-4" />} loading={saving === 'assign'} onClick={() => update({ assign_to_me: true }, 'assign', `Ticket ${t.reference} assigned to you.`)}>
              Assign to me
            </Button>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Conversation" description={`${t.messages.length} message${t.messages.length === 1 ? '' : 's'}`} />
            <CardBody>
              {t.messages.length === 0 ? (
                <EmptyState title="No messages yet" />
              ) : (
                <ol className="space-y-4">
                  {t.messages.map((m) => {
                    const staff = m.author_role === 'admin'
                    return (
                      <li key={m.id} className={cx('flex', staff ? 'justify-end' : 'justify-start')}>
                        <div className={cx('max-w-[85%] rounded-xl border px-4 py-3', staff ? 'border-navy-100 bg-navy-50' : 'border-slate-200 bg-white')}>
                          <div className="mb-1 flex items-center gap-2 text-[12.5px]">
                            <span className="font-semibold text-slate-800">{m.author_name}</span>
                            <Badge tone={staff ? 'navy' : 'neutral'}>{staff ? 'MapleTrust staff' : 'Customer'}</Badge>
                            <span className="tabular text-slate-500">{dateTime(m.created_at)}</span>
                          </div>
                          <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{m.body}</p>
                        </div>
                      </li>
                    )
                  })}
                </ol>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Reply to customer" description="The customer is notified and sees this reply in secure messaging." />
            <CardBody>
              <form onSubmit={sendReply} className="space-y-4" noValidate>
                <Field label="Message" htmlFor={replyId} required error={bodyError} hint={`${body.length.toLocaleString('en-CA')} / ${MAX_BODY.toLocaleString('en-CA')} characters`}>
                  <Textarea id={replyId} rows={5} value={body} maxLength={MAX_BODY} invalid={!!bodyError} onChange={(e) => setBody(e.target.value)} placeholder={`Hello ${t.customer_name.split(' ')[0]}, …`} />
                </Field>
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="w-64">
                    <Field label="Status after reply" htmlFor={replyStatusId}>
                      <Select id={replyStatusId} value={replyStatus} onChange={(e) => setReplyStatus(e.target.value)}>
                        <option value="">Awaiting customer (default)</option>
                        {TICKET_STATUSES.filter((s) => s !== 'awaiting_customer').map((s) => <option key={s} value={s}>{sentenceCase(s)}</option>)}
                      </Select>
                    </Field>
                  </div>
                  <Button type="submit" loading={sending} icon={<Send className="h-4 w-4" />}>Send reply</Button>
                </div>
              </form>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Ticket details" />
            <CardBody className="py-1">
              <DescriptionList
                items={[
                  { label: 'Customer', value: <Link to={`/admin/customers/${t.customer_id}`} className="font-medium text-navy-800 hover:underline">{t.customer_name}</Link> },
                  { label: 'Email', value: <span className="break-all">{t.customer_email}</span> },
                  { label: 'Assigned to', value: t.assigned_to ?? <span className="text-slate-400">Unassigned</span> },
                  { label: 'Opened', value: dateTime(t.created_at) },
                  { label: 'Updated', value: dateTime(t.updated_at) },
                ]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Update ticket" />
            <CardBody className="space-y-4">
              <Field label="Status" htmlFor="ticket-status">
                <Select id="ticket-status" value={status} onChange={(e) => setStatus(e.target.value)}>
                  {TICKET_STATUSES.map((s) => <option key={s} value={s}>{sentenceCase(s)}</option>)}
                </Select>
              </Field>
              <Field label="Priority" htmlFor="ticket-priority">
                <Select id="ticket-priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
                  {PRIORITIES.map((p) => <option key={p} value={p}>{sentenceCase(p)}</option>)}
                </Select>
              </Field>
              {updateError && !confirmClose && <p className="text-[12.5px] text-red-700" role="alert">{updateError}</p>}
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" disabled={!dirty || !!saving} onClick={() => { setStatus(t.status); setPriority(t.priority) }}>Reset</Button>
                <Button
                  size="sm"
                  disabled={!dirty}
                  loading={saving === 'update' && !confirmClose}
                  onClick={() => (status === 'closed' && t.status !== 'closed' ? (setUpdateError(null), setConfirmClose(true)) : saveChanges())}
                >
                  Save changes
                </Button>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClose}
        title="Close ticket"
        confirmLabel="Close ticket"
        tone="danger"
        loading={saving === 'update'}
        error={updateError}
        onCancel={() => setConfirmClose(false)}
        onConfirm={saveChanges}
      >
        <p>Closing <strong>{t.reference}</strong> marks the conversation as finished and notifies {t.customer_name}. The customer will need to open a new ticket for further help.</p>
      </ConfirmDialog>
    </>
  )
}
