import { ChevronDown, HelpCircle, MessageSquare, Search } from 'lucide-react'
import { useId, useState } from 'react'
import { Link } from 'react-router'
import { Button, Card, EmptyState, ErrorState, Field, Input, Skeleton, cx } from '../../components/ui'
import { api } from '../../lib/api'
import type { Faq } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { linkButton, PageIntro } from './components/shared'

function FaqItem({ faq, open, onToggle }: { faq: Faq; open: boolean; onToggle: () => void }) {
  const id = useId()
  return (
    <div className="border-b border-slate-100 last:border-0">
      <h3>
        <button
          type="button"
          id={`${id}-q`}
          aria-expanded={open}
          aria-controls={`${id}-a`}
          onClick={onToggle}
          className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-[15px] font-medium text-slate-900 hover:bg-slate-50"
        >
          {faq.question}
          <ChevronDown className={cx('h-5 w-5 shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} aria-hidden="true" />
        </button>
      </h3>
      <div id={`${id}-a`} role="region" aria-labelledby={`${id}-q`} hidden={!open} className="px-5 pb-5 text-[15px] leading-relaxed text-slate-600">
        {faq.answer}
      </div>
    </div>
  )
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')

export default function FaqPage() {
  const { data, error, loading, reload } = useApi(() => api.get<Faq[]>('/public/faqs'), [])
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<Set<string>>(new Set())

  const term = search.trim().toLowerCase()
  const filtered = (data ?? []).filter((f) => !term || f.question.toLowerCase().includes(term) || f.answer.toLowerCase().includes(term))
  const groups: [string, Faq[]][] = []
  for (const f of filtered) {
    const g = groups.find(([t]) => t === f.topic)
    if (g) g[1].push(f)
    else groups.push([f.topic, [f]])
  }

  const toggle = (q: string) =>
    setOpen((s) => {
      const n = new Set(s)
      if (n.has(q)) n.delete(q)
      else n.add(q)
      return n
    })

  return (
    <>
      <PageIntro eyebrow="Help & FAQ" title="Frequently asked questions">
        Find answers about online banking, accounts, transfers, statements, mortgages and security.
      </PageIntro>

      <section className="mx-auto max-w-7xl px-6 py-10">
        <div className="max-w-xl" role="search">
          <Field label="Search questions" htmlFor="faq-q">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input id="faq-q" type="search" placeholder="For example: password, statements, transfers" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
            </div>
          </Field>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[220px_1fr]">
          {groups.length > 0 && (
            <nav aria-label="FAQ topics" className="hidden lg:block">
              <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-slate-500">Topics</p>
              <ul className="space-y-1">
                {groups.map(([topic, items]) => (
                  <li key={topic}>
                    <a href={`#topic-${slug(topic)}`} className="flex justify-between rounded-md px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-100 hover:text-navy-900">
                      {topic} <span className="text-slate-400">{items.length}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          <div className={cx('space-y-6', groups.length === 0 && 'lg:col-span-2')} aria-live="polite" aria-busy={loading}>
            {loading ? (
              <div className="space-y-3" role="status" aria-label="Loading questions">
                {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14" />)}
              </div>
            ) : error ? (
              <Card><ErrorState message={error} onRetry={reload} /></Card>
            ) : groups.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<HelpCircle className="h-5 w-5" />}
                  title={term ? 'No questions match your search' : 'No questions available'}
                  description={term ? 'Try different keywords, or contact us and we will be happy to help.' : 'Please check back later or contact us.'}
                  action={term ? <Button variant="secondary" size="sm" onClick={() => setSearch('')}>Clear search</Button> : undefined}
                />
              </Card>
            ) : (
              groups.map(([topic, items]) => (
                <section key={topic} id={`topic-${slug(topic)}`} className="scroll-mt-24">
                  <h2 className="mb-2 text-lg font-semibold text-navy-900">{topic}</h2>
                  <Card>
                    {items.map((f) => (
                      <FaqItem key={f.question} faq={f} open={open.has(f.question)} onToggle={() => toggle(f.question)} />
                    ))}
                  </Card>
                </section>
              ))
            )}
          </div>
        </div>

        <Card className="mt-12 flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="flex items-start gap-3">
            <MessageSquare className="mt-0.5 h-5 w-5 text-emerald-600" aria-hidden="true" />
            <div>
              <h2 className="font-semibold text-slate-900">Didn’t find what you were looking for?</h2>
              <p className="text-sm text-slate-600">Our customer care team is here to help.</p>
            </div>
          </div>
          <Link to="/contact" className={linkButton('secondary')}>Contact us</Link>
        </Card>
      </section>
    </>
  )
}
