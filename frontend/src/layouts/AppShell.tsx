import { ChevronsLeft, ChevronsRight, LogOut, Menu, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { DemoBadge, Logo, LogoMark } from '../components/Logo'
import { cx } from '../components/ui'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

export interface NavSection {
  title?: string
  items: NavItem[]
}

const STORAGE_KEY = 'mt.sidebar.collapsed'

/** Authenticated application frame with a collapsible navigation sidebar. */
export default function AppShell({ sections, portalLabel, topRight, accent = 'navy' }: { sections: NavSection[]; portalLabel: string; topRight?: ReactNode; accent?: 'navy' | 'slate' }) {
  const { session, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(STORAGE_KEY) === '1')
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0'), [collapsed])
  useEffect(() => setMobileOpen(false), [location.pathname])

  const signOut = async () => {
    const loginPath = session?.user.role === 'admin' ? '/admin/login' : '/login'
    await logout()
    navigate(loginPath, { replace: true, state: { signedOut: true } })
  }

  const sidebarBg = accent === 'navy' ? 'bg-navy-900' : 'bg-slate-900'
  const sidebar = (
    <div className={cx('flex h-full flex-col text-slate-300', sidebarBg)}>
      <div className={cx('flex h-16 items-center border-b border-white/10', collapsed ? 'justify-center px-2' : 'px-5')}>
        <Link to={sections[0]?.items[0]?.to ?? '/'} aria-label="Home">{collapsed ? <LogoMark tone="light" /> : <Logo tone="light" />}</Link>
      </div>
      {!collapsed && <div className="px-5 pt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">{portalLabel}</div>}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label={portalLabel}>
        {sections.map((section, i) => (
          <div key={i}>
            {section.title && !collapsed && <div className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{section.title}</div>}
            <ul className="space-y-0.5">
              {section.items.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      cx(
                        'group flex items-center gap-3 rounded-lg px-2.5 py-2 text-[14px] font-medium transition-colors',
                        collapsed && 'justify-center',
                        isActive ? 'bg-white/12 text-white' : 'text-slate-300 hover:bg-white/6 hover:text-white',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <item.icon className={cx('h-[18px] w-[18px] shrink-0', isActive ? 'text-emerald-400' : 'text-slate-400 group-hover:text-slate-200')} aria-hidden="true" />
                        {!collapsed && <span>{item.label}</span>}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          className={cx('hidden w-full items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] text-slate-400 hover:bg-white/6 hover:text-white lg:flex', collapsed && 'justify-center')}
          aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
        >
          {collapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" /> Collapse</>}
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-canvas">
      <a href="#app-main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <aside className={cx('sticky top-0 hidden h-screen print:hidden shrink-0 transition-[width] duration-200 lg:block', collapsed ? 'w-[72px]' : 'w-64')}>{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <aside className="relative h-full w-64">{sidebar}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 print:hidden items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-8">
          <div className="flex items-center gap-3">
            <button type="button" className="rounded-md p-2 text-slate-600 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
              <Menu className="h-5 w-5" />
            </button>
            <DemoBadge />
          </div>
          <div className="flex items-center gap-3">
            {topRight}
            <div className="hidden text-right sm:block">
              <div className="text-sm font-medium text-slate-900">{session?.user.display_name}</div>
              <div className="text-[12px] text-slate-500">{session?.user.email}</div>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-100 text-sm font-semibold text-navy-800" aria-hidden="true">
              {session?.user.display_name.split(' ').map((p) => p[0]).slice(0, 2).join('')}
            </div>
            <button type="button" onClick={signOut} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900">
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        </header>
        <main id="app-main" className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-8 sm:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
