import { ChevronDown, Inbox, Mail, Phone } from 'lucide-react'
import { useState } from 'react'
import { Card, PageHeader, Pagination, StatusBadge, cx } from '../../components/ui'
import { api } from '../../lib/api'
import { dateTime, sentenceCase } from '../../lib/format'
import type { ContactMessage, Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { countLabel, TableState, useUrlFilters } from './components/shared'

const PAGE_SIZE = 25

export default function AdminContactMessagesPage() {
  const f = useUrlFilters([] as const)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const { data, error, loading, reload } = useApi(
    () => api.get<Page<ContactMessage>>('/admin/contact-messages', { page: f.page, page_size: PAGE_SIZE }),
    [f.page],
  )

  const toggle = (id: string) =>
    setExpanded((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <>
      <PageHeader eyebrow="Operations" title="Contact requests" description="Enquiries submitted through the public website contact form, newest first." />
      <Card>
        {data && <div className="border-b border-slate-100 px-5 py-3 text-[13px] text-slate-500 tabular">{countLabel(data.total, 'request')}</div>}
        <TableState
          loading={loading}
          error={error}
          onRetry={reload}
          empty={data ? data.items.length === 0 : undefined}
          emptyIcon={<Inbox className="h-5 w-5" />}
          emptyTitle="No contact requests yet"
          emptyDescription="Messages sent from the public Contact us page will appear here."
          columns={5}
        >
          <div className="grid grid-cols-[9rem_14rem_10rem_1fr_7rem_10rem_1.25rem] gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-2.5 text-[12px] font-semibold uppercase tracking-wide text-slate-500" aria-hidden="true">
            <span>Reference</span><span>Name</span><span>Topic</span><span>Message</span><span>Status</span><span>Received</span><span />
          </div>
          <ul className="divide-y divide-slate-100">
            {data?.items.map((m) => {
              const open = expanded.has(m.id)
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => toggle(m.id)}
                    aria-expanded={open}
                    className="grid w-full grid-cols-[9rem_14rem_10rem_1fr_7rem_10rem_1.25rem] items-center gap-4 px-5 py-3 text-left text-sm transition-colors hover:bg-slate-50/80"
                  >
                    <span className="tabular text-[12.5px] text-slate-500">{m.reference}</span>
                    <span className="truncate font-medium text-slate-900">{m.name}</span>
                    <span className="truncate text-slate-600">{sentenceCase(m.topic)}</span>
                    <span className={cx('truncate text-slate-600', open && 'invisible')}>{m.message}</span>
                    <span><StatusBadge status={m.status} /></span>
                    <span className="tabular text-[13px] text-slate-500">{dateTime(m.created_at)}</span>
                    <ChevronDown className={cx('h-4 w-4 text-slate-400 transition-transform', open && 'rotate-180')} aria-hidden="true" />
                  </button>
                  {open && (
                    <div className="bg-slate-50/60 px-5 pb-5 pt-1">
                      <div className="flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-slate-600">
                        <a href={`mailto:${m.email}`} className="inline-flex items-center gap-1.5 text-navy-800 hover:underline"><Mail className="h-3.5 w-3.5" />{m.email}</a>
                        {m.phone && <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" />{m.phone}</span>}
                      </div>
                      <p className="mt-3 max-w-4xl whitespace-pre-wrap rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm leading-relaxed text-slate-800">{m.message}</p>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </TableState>
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onChange={f.setPage} />}
      </Card>
    </>
  )
}
