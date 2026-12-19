import { Menu, MapPin, Phone, X } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { DemoBadge, Logo } from '../components/Logo'
import { cx } from '../components/ui'

const NAV = [
  { to: '/personal', label: 'Personal Banking' },
  { to: '/products', label: 'Products & Rates' },
  { to: '/mortgage-calculator', label: 'Mortgage Calculator' },
  { to: '/branches', label: 'Branches' },
  { to: '/faq', label: 'Help & FAQ' },
]

export default function PublicLayout() {
  const { session } = useAuth()
  const [open, setOpen] = useState(false)
  const home = session ? (session.user.role === 'admin' ? '/admin' : '/app') : '/login'

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <div className="border-b border-slate-200 bg-slate-50 text-[12.5px] text-slate-600">
        <div className="mx-auto flex h-9 max-w-7xl items-center justify-between px-6">
          <DemoBadge />
          <div className="flex items-center gap-5">
            <Link to="/branches" className="inline-flex items-center gap-1.5 hover:text-navy-900"><MapPin className="h-3.5 w-3.5" /> Find a branch</Link>
            <Link to="/contact" className="inline-flex items-center gap-1.5 hover:text-navy-900"><Phone className="h-3.5 w-3.5" /> Contact us</Link>
            <span className="hidden sm:inline">English (Canada)</span>
          </div>
        </div>
      </div>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-6 px-6">
          <Link to="/" aria-label="MapleTrust Financial home"><Logo /></Link>
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) => cx('rounded-md px-3 py-2 text-[14px] font-medium transition-colors', isActive ? 'text-navy-900 bg-navy-50' : 'text-slate-600 hover:text-navy-900')}
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link to={home} className="inline-flex h-10 items-center rounded-lg bg-navy-900 px-4 text-sm font-medium text-white shadow-sm hover:bg-navy-800">
              {session ? 'Go to online banking' : 'Sign in'}
            </Link>
            <button type="button" className="rounded-md p-2 text-slate-600 lg:hidden" onClick={() => setOpen(!open)} aria-label="Toggle menu" aria-expanded={open}>
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {open && (
          <nav className="border-t border-slate-100 px-6 py-3 lg:hidden" aria-label="Mobile">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} onClick={() => setOpen(false)} className="block rounded-md px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                {n.label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <footer className="bg-navy-950 text-slate-300">
        <div className="mx-auto grid max-w-7xl gap-10 px-6 py-12 md:grid-cols-4">
          <div className="space-y-3">
            <Logo tone="light" />
            <p className="text-sm text-slate-400">Banking with confidence.</p>
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold text-white">Banking</h3>
            <ul className="space-y-2 text-sm">
              <li><Link className="hover:text-white" to="/personal">Personal banking</Link></li>
              <li><Link className="hover:text-white" to="/products">Accounts & cards</Link></li>
              <li><Link className="hover:text-white" to="/mortgage-calculator">Mortgage calculator</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold text-white">Support</h3>
            <ul className="space-y-2 text-sm">
              <li><Link className="hover:text-white" to="/faq">Frequently asked questions</Link></li>
              <li><Link className="hover:text-white" to="/branches">Branch directory</Link></li>
              <li><Link className="hover:text-white" to="/contact">Contact us</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold text-white">Online banking</h3>
            <ul className="space-y-2 text-sm">
              <li><Link className="hover:text-white" to="/login">Customer sign-in</Link></li>
              <li><Link className="hover:text-white" to="/admin/login">Staff sign-in</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <p className="mx-auto max-w-7xl px-6 py-5 text-[12.5px] leading-relaxed text-slate-400">
            MapleTrust Financial is a fictional institution operated as a cybersecurity demonstration environment. All customers, accounts,
            transactions, branches and products are synthetic. No real financial services are offered and no real funds are held.
          </p>
        </div>
      </footer>
    </div>
  )
}
