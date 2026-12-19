import { ArrowLeftRight, Bell, CheckCheck, FileText, Info, Receipt, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Pagination, Skeleton, Tabs, cx, useToast } from '../../components/ui'
import { api, errorMessage } from '../../lib/api'
import { dateTime, sentenceCase } from '../../lib/format'
import type { Notification, Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'

function CategoryIcon({ category }: { category: string }) {
  const c = category.toLowerCase()
  const Icon = c.includes('security') ? ShieldCheck : c.includes('transfer') ? ArrowLeftRight : c.includes('payment') || c.includes('bill') ? Receipt : c.includes('statement') || c.includes('document') ? FileText : Info
  return <Icon className="h-4 w-4" aria-hidden="true" />
}

export default function NotificationsPage() {
  const toast = useToast()
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState<string | null>(null)

  const list = useApi(() => api.get<Page<Notification>>('/notifications', { unread_only: filter === 'unread' || undefined, page, page_size: 15 }), [filter, page])
  const unread = useApi(() => api.get<Page<Notification>>('/notifications', { unread_only: true, page_size: 1 }), [])
  const unreadCount = unread.data?.total ?? 0

  const markRead = async (n: Notification) => {
    setBusy(n.id)
    try {
      const updated = await api.post<Notification>(`/notifications/${n.id}/read`)
      list.setData((d) => d && { ...d, items: d.items.map((x) => (x.id === n.id ? updated : x)) })
      void unread.reload()
      window.dispatchEvent(new Event('mt:notifications-changed'))
      if (filter === 'unread') void list.reload()
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const markAll = async () => {
    setBusy('all')
    try {
      const res = await api.post<{ message: string }>('/notifications/read-all')
      toast('success', res.message)
      void list.reload()
      void unread.reload()
      window.dispatchEvent(new Event('mt:notifications-changed'))
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Security alerts and updates about your accounts."
        actions={
          <Button variant="secondary" icon={<CheckCheck className="h-4 w-4" />} disabled={unreadCount === 0} loading={busy === 'all'} onClick={markAll}>
            Mark all as read
          </Button>
        }
      />
      <Card>
        <div className="px-5 pt-2">
          <Tabs
            items={[
              { value: 'all', label: 'All' },
              { value: 'unread', label: 'Unread', count: unreadCount },
            ]}
            value={filter}
            onChange={(v) => {
              setFilter(v)
              setPage(1)
            }}
          />
        </div>
        {list.error ? (
          <ErrorState message={list.error} onRetry={list.reload} />
        ) : list.loading && !list.data ? (
          <div className="space-y-3 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : !list.data || list.data.items.length === 0 ? (
          <EmptyState icon={<Bell className="h-5 w-5" />} title={filter === 'unread' ? "You're all caught up" : 'No notifications'} description={filter === 'unread' ? 'You have no unread notifications.' : 'Alerts about your accounts will appear here.'} />
        ) : (
          <>
            <ul className="divide-y divide-slate-100">
              {list.data.items.map((n) => (
                <li key={n.id} className={cx('flex gap-4 px-5 py-4', !n.read_at && 'bg-navy-50/40')}>
                  <div className={cx('mt-0.5 h-fit rounded-lg p-2', n.read_at ? 'bg-slate-100 text-slate-500' : 'bg-navy-100 text-navy-800')}>
                    <CategoryIcon category={n.category} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={cx('text-sm', n.read_at ? 'text-slate-800' : 'font-semibold text-slate-900')}>{n.title}</p>
                      <Badge tone={n.read_at ? 'neutral' : 'navy'}>{sentenceCase(n.category)}</Badge>
                      {!n.read_at && <Badge tone="emerald">Unread</Badge>}
                    </div>
                    <p className="mt-1 text-[13.5px] text-slate-600">{n.body}</p>
                    <p className="mt-1 text-[12px] text-slate-400">{dateTime(n.created_at)}</p>
                  </div>
                  {!n.read_at && (
                    <Button variant="ghost" size="sm" className="shrink-0 self-start" loading={busy === n.id} onClick={() => markRead(n)} aria-label={`Mark “${n.title}” as read`}>
                      Mark as read
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <Pagination page={list.data.page} pages={list.data.pages} total={list.data.total} pageSize={list.data.page_size} onChange={setPage} />
          </>
        )}
      </Card>
    </div>
  )
}
