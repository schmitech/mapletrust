import { Send, XCircle } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router'
import { LogoMark } from '../../components/Logo'
import { Alert, Button, Card, CardBody, CardHeader, ConfirmDialog, ErrorState, Field, PageHeader, Skeleton, StatusBadge, Textarea, cx, useToast } from '../../components/ui'
import { api, errorMessage } from '../../lib/api'
import { dateTime } from '../../lib/format'
import type { TicketDetail, TicketMessage } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { BackLink } from './components/shared'

function MessageBubble({ m }: { m: TicketMessage }) {
  const staff = m.author_role === 'admin'
  return (
    <li className={cx('flex gap-3', !staff && 'flex-row-reverse')}>
      {staff ? (
        <LogoMark className="h-8 w-8 shrink-0" />
      ) : (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-100 text-[12px] font-semibold text-navy-800" aria-hidden="true">
          {m.author_name.split(' ').map((p) => p[0]).slice(0, 2).join('')}
        </div>
      )}
      <div className={cx('max-w-[75%] rounded-xl border px-4 py-3', staff ? 'border-slate-200 bg-white' : 'border-navy-100 bg-navy-50')}>
        <div className="mb-1 flex flex-wrap items-baseline gap-x-2 text-[12.5px]">
          <span className="font-semibold text-slate-900">{staff ? `${m.author_name} · MapleTrust Support` : `${m.author_name} (you)`}</span>
          <span className="text-slate-500">{dateTime(m.created_at)}</span>
        </div>
        <p className="whitespace-pre-wrap break-words text-sm text-slate-800">{m.body}</p>
      </div>
    </li>
  )
}

export default function TicketPage() {
  const { ticketId = '' } = useParams()
  const toast = useToast()
  const { data: t, error, reload, setData } = useApi(() => api.get<TicketDetail>(`/support/tickets/${ticketId}`), [ticketId])
  const [reply, setReply] = useState('')
  const [replyError, setReplyError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [closing, setClosing] = useState(false)
  const [closeBusy, setCloseBusy] = useState(false)
  const [closeError, setCloseError] = useState<string | null>(null)

  if (error)
    return (
      <div>
        <BackLink to="/app/support">Support requests</BackLink>
        <Card><ErrorState message={error} onRetry={reload} /></Card>
      </div>
    )
  if (!t)
    return (
      <div className="max-w-4xl space-y-4" role="status" aria-label="Loading support request">
        <Skeleton className="h-8 w-96" />
        <Skeleton className="h-72" />
      </div>
    )

  const closed = t.status === 'closed'

  const send = async (ev: FormEvent) => {
    ev.preventDefault()
    const body = reply.trim()
    if (!body) return setReplyError('Enter a message.')
    if (body.length > 4000) return setReplyError('Messages must be 4,000 characters or fewer.')
    setReplyError(null)
    setSending(true)
    try {
      const m = await api.post<TicketMessage>(`/support/tickets/${t.id}/messages`, { body })
      setData({ ...t, messages: [...t.messages, m] })
      setReply('')
      void reload()
    } catch (err) {
      setReplyError(errorMessage(err))
    } finally {
      setSending(false)
    }
  }

  const close = async () => {
    setCloseBusy(true)
    setCloseError(null)
    try {
      await api.post(`/support/tickets/${t.id}/close`)
      toast('success', `Support request ${t.reference} closed.`)
      setClosing(false)
      void reload()
    } catch (err) {
      setCloseError(errorMessage(err))
    } finally {
      setCloseBusy(false)
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <BackLink to="/app/support">Support requests</BackLink>
        <PageHeader
          title={t.subject}
          eyebrow={<span className="font-mono">{t.reference}</span>}
          description={
            <span className="flex flex-wrap items-center gap-2">
              <StatusBadge status={t.status} /> <span>{t.category}</span> <span className="text-slate-400">·</span> <span>Opened {dateTime(t.created_at)}</span>
            </span>
          }
          actions={!closed && <Button variant="secondary" icon={<XCircle className="h-4 w-4" />} onClick={() => { setCloseError(null); setClosing(true) }}>Close request</Button>}
        />
      </div>

      <Card>
        <CardHeader title="Conversation" description={`${t.messages.length} message${t.messages.length === 1 ? '' : 's'}`} />
        <CardBody>
          <ol className="space-y-4" aria-label="Messages">
            {t.messages.map((m) => <MessageBubble key={m.id} m={m} />)}
          </ol>
        </CardBody>
        <div className="border-t border-slate-100 px-5 py-4">
          {closed ? (
            <Alert tone="info">This request is closed. If you need more help, please open a new support request.</Alert>
          ) : (
            <form onSubmit={send} noValidate className="space-y-3">
              {t.status === 'awaiting_customer' && <Alert tone="warning">MapleTrust Support is waiting for your reply.</Alert>}
              <Field label="Reply" htmlFor="ticket-reply" error={replyError ?? undefined} hint={`${reply.length.toLocaleString('en-CA')}/4,000 characters`}>
                <Textarea id="ticket-reply" rows={4} maxLength={4000} value={reply} invalid={!!replyError} onChange={(e) => setReply(e.target.value)} placeholder="Write your message to MapleTrust Support" />
              </Field>
              <div className="flex justify-end">
                <Button type="submit" icon={<Send className="h-4 w-4" />} loading={sending}>Send reply</Button>
              </div>
            </form>
          )}
        </div>
      </Card>

      <ConfirmDialog open={closing} title="Close support request" confirmLabel="Close request" onConfirm={close} onCancel={() => setClosing(false)} loading={closeBusy} error={closeError}>
        <p>Close <strong>{t.reference}</strong>? You will not be able to reply to this request once it is closed.</p>
      </ConfirmDialog>
    </div>
  )
}
