import { ArrowRight, Calculator, Clock, KeyRound, Lock, MapPin, MessageSquare, ShieldCheck, UserCheck } from 'lucide-react'
import { Link } from 'react-router'
import { Card, ErrorState, Skeleton } from '../../components/ui'
import { api } from '../../lib/api'
import { money, toNumber } from '../../lib/format'
import type { Product } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { CATEGORIES, linkButton, percent } from './components/shared'

const QUICK_LINKS = [
  { to: '/mortgage-calculator', icon: Calculator, title: 'Mortgage calculator', text: 'Estimate payments, default insurance and total interest for a home purchase.' },
  { to: '/branches', icon: MapPin, title: 'Find a branch', text: 'Search our branch directory by city, postal code or province.' },
  { to: '/contact', icon: MessageSquare, title: 'Contact us', text: 'Send a message to our customer care team or call our support centre.' },
]

const TRUST = [
  { icon: Lock, title: 'Encrypted connections', text: 'Online banking traffic is encrypted between your browser and MapleTrust.' },
  { icon: Clock, title: 'Automatic sign-out', text: 'Sessions end after 15 minutes of inactivity to protect unattended devices.' },
  { icon: KeyRound, title: 'Account lockout', text: 'Repeated failed sign-in attempts temporarily lock the account.' },
  { icon: UserCheck, title: 'We never ask for your password', text: 'MapleTrust will never request your password by email, text or phone.' },
]

function productValue(p: Product) {
  if (p.rate != null) return { value: percent(p.rate), label: p.rate_label ?? 'Interest rate' }
  if (p.monthly_fee != null) return { value: toNumber(p.monthly_fee) === 0 ? 'No fee' : money(p.monthly_fee), label: 'Monthly fee' }
  return null
}

export default function HomePage() {
  const { data: products, error, loading, reload } = useApi(() => api.get<Product[]>('/public/products'), [])
  const rated = (products ?? []).filter((p) => p.rate != null && p.category !== 'credit').slice(0, 4)

  return (
    <>
      {/* Hero */}
      <section className="bg-navy-900 text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-6 py-14 lg:grid-cols-[1.25fr_1fr]">
          <div>
            <p className="text-[13px] font-semibold uppercase tracking-wider text-emerald-100">MapleTrust Financial</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight">Banking with confidence.</h1>
            <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-slate-300">
              Chequing, savings, credit cards, mortgages and investments from a Canadian bank that puts clarity and security first.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/login" className={linkButton('inverse')}>Sign in to online banking</Link>
              <Link to="/products" className={linkButton('inverse-outline')}>Explore products and rates</Link>
            </div>
          </div>

          <div className="rounded-xl bg-white p-6 text-slate-800 shadow-lg">
            <div className="flex items-baseline justify-between">
              <h2 className="text-base font-semibold text-navy-900">Today’s rates</h2>
              <Link to="/products" className="text-[13px] font-medium text-navy-700 hover:text-navy-900">All rates</Link>
            </div>
            {loading ? (
              <div className="mt-4 space-y-3" role="status" aria-label="Loading rates">
                {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}
              </div>
            ) : error ? (
              <ErrorState message={error} onRetry={reload} />
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {rated.map((p) => (
                  <li key={p.slug} className="flex items-center justify-between gap-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-slate-900">{p.name}</p>
                      <p className="text-[12.5px] text-slate-500">{p.rate_label}</p>
                    </div>
                    <span className="tabular text-xl font-semibold text-navy-900">{percent(p.rate as string)}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-[12px] text-slate-500">Rates are subject to change without notice.</p>
          </div>
        </div>
      </section>

      {/* Product highlights */}
      <section className="mx-auto max-w-7xl px-6 py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-navy-900">Products for every stage of life</h2>
            <p className="mt-1 text-slate-600">Compare accounts, cards and borrowing options.</p>
          </div>
          <Link to="/products" className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-800 hover:text-navy-600">
            View all products <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {loading
            ? CATEGORIES.map((c) => <Skeleton key={c.value} className="h-52" />)
            : error
              ? <div className="sm:col-span-2 lg:col-span-5"><Card><ErrorState message={error} onRetry={reload} /></Card></div>
              : CATEGORIES.map((c) => {
                  const p = products?.find((x) => x.category === c.value)
                  if (!p) return null
                  const v = productValue(p)
                  const Icon = c.icon
                  return (
                    <Link key={c.value} to={`/products?category=${c.value}`} className="group">
                      <Card className="flex h-full flex-col p-5 transition-colors group-hover:border-navy-500">
                        <div className="w-fit rounded-lg bg-navy-50 p-2.5 text-navy-700"><Icon className="h-5 w-5" aria-hidden="true" /></div>
                        <p className="mt-4 text-[12px] font-semibold uppercase tracking-wide text-emerald-700">{c.label}</p>
                        <h3 className="mt-1 font-semibold text-slate-900">{p.name}</h3>
                        <p className="mt-1 flex-1 text-[13.5px] leading-relaxed text-slate-600">{p.summary}</p>
                        {v && (
                          <p className="mt-4 border-t border-slate-100 pt-3">
                            <span className="tabular text-lg font-semibold text-navy-900">{v.value}</span>
                            <span className="block text-[12px] text-slate-500">{v.label}</span>
                          </p>
                        )}
                      </Card>
                    </Link>
                  )
                })}
        </div>
      </section>

      {/* Quick links */}
      <section className="border-y border-slate-200 bg-canvas">
        <div className="mx-auto grid max-w-7xl gap-5 px-6 py-12 md:grid-cols-3">
          {QUICK_LINKS.map(({ to, icon: Icon, title, text }) => (
            <Link key={to} to={to} className="group flex gap-4 rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-navy-500">
              <div className="h-fit rounded-lg bg-emerald-50 p-2.5 text-emerald-700"><Icon className="h-5 w-5" aria-hidden="true" /></div>
              <div>
                <h2 className="flex items-center gap-1.5 font-semibold text-navy-900">
                  {title} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </h2>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Security */}
      <section className="mx-auto max-w-7xl px-6 py-14">
        <div className="grid gap-10 lg:grid-cols-[1fr_2fr]">
          <div>
            <div className="w-fit rounded-lg bg-navy-900 p-2.5 text-white"><ShieldCheck className="h-6 w-6" aria-hidden="true" /></div>
            <h2 className="mt-4 text-2xl font-semibold tracking-tight text-navy-900">Your security comes first</h2>
            <p className="mt-2 leading-relaxed text-slate-600">
              We protect your accounts with layered safeguards, and we help you recognize and avoid fraud.
            </p>
            <Link to="/faq" className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-navy-800 hover:text-navy-600">
              Security questions answered <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            {TRUST.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex gap-3">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
                <div>
                  <h3 className="font-semibold text-slate-900">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <p className="mt-12 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          Demo environment: MapleTrust Financial is fictional. All products, rates, customers and accounts shown are synthetic.
        </p>
      </section>
    </>
  )
}
