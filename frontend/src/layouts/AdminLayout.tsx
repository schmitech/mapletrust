import { Activity, ArrowRightLeft, Building2, ClipboardList, Inbox, KeyRound, LayoutDashboard, LifeBuoy, ShieldCheck, Users, Wallet } from 'lucide-react'
import AppShell, { type NavSection } from './AppShell'

const sections: NavSection[] = [
  { items: [{ to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true }] },
  {
    title: 'Operations',
    items: [
      { to: '/admin/customers', label: 'Customers', icon: Users },
      { to: '/admin/accounts', label: 'Accounts', icon: Wallet },
      { to: '/admin/transactions', label: 'Transaction monitoring', icon: ArrowRightLeft },
      { to: '/admin/support', label: 'Support tickets', icon: LifeBuoy },
      { to: '/admin/contact-messages', label: 'Contact requests', icon: Inbox },
    ],
  },
  {
    title: 'Oversight',
    items: [
      { to: '/admin/activity', label: 'Application activity', icon: Activity },
      { to: '/admin/auth-events', label: 'Authentication history', icon: ShieldCheck },
      { to: '/admin/audit-logs', label: 'Audit logs', icon: ClipboardList },
    ],
  },
  { title: 'Account', items: [{ to: '/admin/security', label: 'Password & security', icon: KeyRound }] },
]

export default function AdminLayout() {
  return (
    <AppShell
      sections={sections}
      portalLabel="Administration"
      accent="slate"
      topRight={
        <span className="hidden items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-[12px] font-semibold text-white md:inline-flex">
          <Building2 className="h-3.5 w-3.5" /> Staff portal
        </span>
      }
    />
  )
}
