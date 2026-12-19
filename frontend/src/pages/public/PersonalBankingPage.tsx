import { ArrowRight, Bell, Check, CreditCard, FileText, Home, LogIn, PiggyBank, Repeat, Smartphone, Wallet } from 'lucide-react'
import { Link } from 'react-router'
import { Card } from '../../components/ui'
import { linkButton, PageIntro } from './components/shared'

const SECTIONS = [
  {
    icon: Wallet,
    title: 'Everyday banking',
    text: 'Chequing accounts built for daily spending, with options for heavy, light and student banking needs.',
    points: ['Unlimited or low-cost transaction plans', 'Free online bill payments', 'Mobile cheque deposit', 'Fee waivers with a minimum balance'],
    link: { to: '/products?category=chequing', label: 'Compare chequing accounts' },
  },
  {
    icon: PiggyBank,
    title: 'Saving and investing',
    text: 'Put your money to work with high-interest savings, a Tax-Free Savings Account and guaranteed investments.',
    points: ['Interest calculated daily', 'Tax-free growth in a TFSA', 'Guaranteed Investment Certificates', 'Free transfers between your accounts'],
    link: { to: '/products?category=savings', label: 'View savings rates' },
  },
  {
    icon: CreditCard,
    title: 'Credit cards',
    text: 'Earn cashback on everyday purchases or rewards towards travel, with clear rates and fees.',
    points: ['Cashback on every purchase', 'Travel rewards options', 'Transparent purchase interest rates', 'Statements in online banking'],
    link: { to: '/products?category=credit', label: 'Compare credit cards' },
  },
  {
    icon: Home,
    title: 'Borrowing for your home',
    text: 'Fixed and variable rate mortgages with flexible amortization and payment frequency options.',
    points: ['5-year fixed and variable terms', 'Monthly to accelerated weekly payments', 'Default insurance guidance', 'Mortgage specialists available'],
    link: { to: '/mortgage-calculator', label: 'Estimate your mortgage payments' },
  },
]

const DIGITAL = [
  { icon: Smartphone, title: 'Account overview', text: 'See balances and recent activity for all of your accounts in one place.' },
  { icon: Repeat, title: 'Transfers', text: 'Move money between your accounts, immediately or on a schedule.' },
  { icon: FileText, title: 'Bill payments and statements', text: 'Pay saved payees and download monthly statements and tax documents.' },
  { icon: Bell, title: 'Alerts and secure messages', text: 'Receive account notifications and contact customer care securely.' },
]

export default function PersonalBankingPage() {
  return (
    <>
      <PageIntro eyebrow="Personal banking" title="Banking that fits your everyday life">
        From your first chequing account to your first home, MapleTrust offers straightforward products, transparent fees and
        support in branch, by phone and online.
      </PageIntro>

      <section className="mx-auto max-w-7xl px-6 py-12">
        <div className="grid gap-6 md:grid-cols-2">
          {SECTIONS.map(({ icon: Icon, title, text, points, link }) => (
            <Card key={title} className="flex flex-col p-6">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-navy-50 p-2.5 text-navy-700"><Icon className="h-5 w-5" aria-hidden="true" /></div>
                <h2 className="text-lg font-semibold text-navy-900">{title}</h2>
              </div>
              <p className="mt-3 leading-relaxed text-slate-600">{text}</p>
              <ul className="mt-4 grid flex-1 gap-2 sm:grid-cols-2">
                {points.map((p) => (
                  <li key={p} className="flex gap-2 text-sm text-slate-700">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    {p}
                  </li>
                ))}
              </ul>
              <Link to={link.to} className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-navy-800 hover:text-navy-600">
                {link.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Card>
          ))}
        </div>
      </section>

      <section className="border-y border-slate-200 bg-canvas">
        <div className="mx-auto max-w-7xl px-6 py-12">
          <h2 className="text-2xl font-semibold tracking-tight text-navy-900">Digital banking</h2>
          <p className="mt-1 max-w-2xl text-slate-600">Online banking is included with every MapleTrust personal account at no extra cost.</p>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {DIGITAL.map(({ icon: Icon, title, text }) => (
              <div key={title}>
                <Icon className="h-6 w-6 text-emerald-600" aria-hidden="true" />
                <h3 className="mt-3 font-semibold text-slate-900">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-12">
        <Card className="flex flex-wrap items-center justify-between gap-6 p-6">
          <div className="flex items-start gap-4">
            <div className="rounded-lg bg-emerald-50 p-2.5 text-emerald-700"><LogIn className="h-5 w-5" aria-hidden="true" /></div>
            <div>
              <h2 className="text-lg font-semibold text-navy-900">Already a customer?</h2>
              <p className="mt-1 text-slate-600">Sign in to view your accounts, move money and pay bills.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/login" className={linkButton('primary')}>Sign in</Link>
            <Link to="/contact" className={linkButton('secondary')}>Talk to an advisor</Link>
          </div>
        </Card>
      </section>
    </>
  )
}
