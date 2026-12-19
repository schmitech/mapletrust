import { ArrowRight, Check, CreditCard, Home, LineChart, PiggyBank, Wallet, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Badge, Card, cx } from '../../../components/ui'
import { money, toNumber } from '../../../lib/format'
import type { Product } from '../../../lib/types'

/** Light grey page band with the page title, used at the top of each public page. */
export function PageIntro({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <section className="border-b border-slate-200 bg-canvas">
      <div className="mx-auto max-w-7xl px-6 py-10">
        {eyebrow && <p className="text-[13px] font-semibold uppercase tracking-wider text-emerald-700">{eyebrow}</p>}
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-navy-900">{title}</h1>
        {children && <p className="mt-2 max-w-3xl text-base leading-relaxed text-slate-600">{children}</p>}
      </div>
    </section>
  )
}

/** Button styling for router links (the shared Button renders a <button>). */
export function linkButton(variant: 'primary' | 'secondary' | 'inverse' | 'inverse-outline' = 'primary') {
  return cx(
    'inline-flex h-11 items-center justify-center gap-2 rounded-lg px-5 text-sm font-medium transition-colors',
    variant === 'primary' && 'bg-navy-900 text-white shadow-sm hover:bg-navy-800',
    variant === 'secondary' && 'border border-slate-300 bg-white text-navy-900 shadow-sm hover:border-slate-400 hover:bg-slate-50',
    variant === 'inverse' && 'bg-white text-navy-900 shadow-sm hover:bg-slate-100',
    variant === 'inverse-outline' && 'border border-white/40 text-white hover:bg-white/10',
  )
}

export type Category = Product['category']

export const CATEGORIES: { value: Category; label: string; icon: LucideIcon; blurb: string }[] = [
  { value: 'chequing', label: 'Chequing', icon: Wallet, blurb: 'Everyday accounts for spending and bill payments.' },
  { value: 'savings', label: 'Savings', icon: PiggyBank, blurb: 'Grow your savings, including tax-free options.' },
  { value: 'credit', label: 'Credit cards', icon: CreditCard, blurb: 'Cashback and travel rewards cards.' },
  { value: 'mortgage', label: 'Mortgages', icon: Home, blurb: 'Fixed and variable rate home financing.' },
  { value: 'investing', label: 'Investing', icon: LineChart, blurb: 'Guaranteed investments with predictable returns.' },
]

export const categoryMeta = (c: string) => CATEGORIES.find((x) => x.value === c) ?? CATEGORIES[0]

export const percent = (v: string | number) => `${toNumber(v).toFixed(2)}%`

/** Full product card used on the products page. */
export function ProductCard({ product }: { product: Product }) {
  const meta = categoryMeta(product.category)
  const Icon = meta.icon
  const isMortgage = product.category === 'mortgage'
  return (
    <Card className="flex h-full flex-col">
      <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
        <div className="rounded-lg bg-navy-50 p-2.5 text-navy-700"><Icon className="h-5 w-5" aria-hidden="true" /></div>
        <div className="min-w-0">
          <Badge tone="navy">{meta.label}</Badge>
          <h2 className="mt-1.5 text-[17px] font-semibold text-slate-900">{product.name}</h2>
        </div>
      </div>
      <div className="flex flex-1 flex-col px-5 py-4">
        <p className="text-sm leading-relaxed text-slate-600">{product.summary}</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 px-4 py-3">
          <div>
            <dt className="text-[12px] font-medium text-slate-500">{product.rate_label ?? 'Interest rate'}</dt>
            <dd className="tabular mt-0.5 text-xl font-semibold text-navy-900">{product.rate != null ? percent(product.rate) : 'Not applicable'}</dd>
          </div>
          <div>
            <dt className="text-[12px] font-medium text-slate-500">Monthly fee</dt>
            <dd className="tabular mt-0.5 text-xl font-semibold text-navy-900">
              {product.monthly_fee == null ? 'None' : toNumber(product.monthly_fee) === 0 ? 'No fee' : money(product.monthly_fee)}
            </dd>
          </div>
        </dl>
        <ul className="mt-4 flex-1 space-y-2">
          {product.features.map((f) => (
            <li key={f} className="flex gap-2 text-sm text-slate-700">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              {f}
            </li>
          ))}
        </ul>
        <div className="mt-5 border-t border-slate-100 pt-4">
          {isMortgage && product.rate != null ? (
            <Link to={`/mortgage-calculator?rate=${toNumber(product.rate)}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-800 hover:text-navy-600">
              Estimate payments at this rate <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : (
            <Link to={`/contact?topic=${encodeURIComponent(product.category === 'credit' ? 'Credit cards' : 'Personal banking')}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-800 hover:text-navy-600">
              Speak with an advisor <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
    </Card>
  )
}
