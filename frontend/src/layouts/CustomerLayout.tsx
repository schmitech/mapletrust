import { ArrowLeftRight, Bell, FileText, Home, LifeBuoy, Receipt, UserRound, Wallet, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { api } from '../lib/api'
import type { Page, Notification } from '../lib/types'
import AppShell, { type NavSection } from './AppShell'

const sections: NavSection[] = [
  {
    items: [
      { to: '/app', label: 'Overview', icon: Home, end: true },
      { to: '/app/accounts', label: 'Accounts', icon: Wallet },
      { to: '/app/transactions', label: 'Transactions', icon: Search },
    ],
  },
  {
    title: 'Move money',
    items: [
      { to: '/app/transfers', label: 'Transfers', icon: ArrowLeftRight },
      { to: '/app/payments', label: 'Bill payments', icon: Receipt },
    ],
  },
  {
    title: 'Manage',
    items: [
      { to: '/app/documents', label: 'Statements', icon: FileText },
      { to: '/app/notifications', label: 'Notifications', icon: Bell },
      { to: '/app/support', label: 'Support', icon: LifeBuoy },
      { to: '/app/profile', label: 'Profile & security', icon: UserRound },
    ],
  },
]

function NotificationBell() {
  const location = useLocation()
  const [unread, setUnread] = useState(0)
  useEffect(() => {
    const load = () =>
      api
        .get<Page<Notification>>('/notifications', { unread_only: true, page_size: 1 })
        .then((p) => setUnread(p.total))
        .catch(() => setUnread(0))
    void load()
    window.addEventListener('mt:notifications-changed', load)
    return () => window.removeEventListener('mt:notifications-changed', load)
  }, [location.pathname])
  return (
    <Link to="/app/notifications" className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label={`Notifications, ${unread} unread`}>
      <Bell className="h-5 w-5" />
      {unread > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10.5px] font-semibold text-white">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  )
}

export default function CustomerLayout() {
  return <AppShell sections={sections} portalLabel="Online banking" topRight={<NotificationBell />} />
}
