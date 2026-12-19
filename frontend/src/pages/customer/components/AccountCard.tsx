import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { Card, StatusBadge, cx } from '../../../components/ui'
import { maskAccount, money, toNumber } from '../../../lib/format'
import type { Account } from '../../../lib/types'
import { ACCOUNT_TYPE_LABEL, AccountTypeIcon, accountName, balanceOwing } from './shared'

export function AccountCard({ account: a }: { account: Account }) {
  const credit = a.account_type === 'credit'
  const limit = toNumber(a.credit_limit)
  const used = credit && limit > 0 ? Math.min(100, (balanceOwing(a) / limit) * 100) : 0
  return (
    <Card className="group transition-shadow hover:shadow-md">
      <Link to={`/app/accounts/${a.id}`} className="block rounded-xl p-5" aria-label={`${accountName(a)} ${maskAccount(a.account_number)}, view details`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={cx('rounded-lg p-2.5', credit ? 'bg-slate-100 text-slate-700' : a.account_type === 'savings' ? 'bg-emerald-50 text-emerald-700' : 'bg-navy-50 text-navy-700')}>
              <AccountTypeIcon type={a.account_type} className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[15px] font-semibold text-slate-900">{accountName(a)}</p>
              <p className="tabular text-[13px] text-slate-500">
                {ACCOUNT_TYPE_LABEL[a.account_type]} · {maskAccount(a.account_number)}
              </p>
            </div>
          </div>
          {a.status !== 'active' ? <StatusBadge status={a.status} /> : <ChevronRight className="h-5 w-5 text-slate-300 transition-colors group-hover:text-navy-700" aria-hidden="true" />}
        </div>

        {credit ? (
          <div className="mt-5">
            <p className="text-[12.5px] font-medium text-slate-500">Balance owing</p>
            <p className="tabular mt-0.5 text-2xl font-semibold tracking-tight text-slate-900">{money(balanceOwing(a))}</p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
              <div className="h-full rounded-full bg-navy-700" style={{ width: `${used}%` }} />
            </div>
            <p className="tabular mt-2 text-[12.5px] text-slate-500">
              {money(a.available_balance)} available of {money(limit)} limit
            </p>
          </div>
        ) : (
          <div className="mt-5">
            <p className="text-[12.5px] font-medium text-slate-500">Available balance</p>
            <p className="tabular mt-0.5 text-2xl font-semibold tracking-tight text-slate-900">{money(a.available_balance)}</p>
            <p className="tabular mt-2 text-[12.5px] text-slate-500">
              Current balance {money(a.balance)}
              {a.interest_rate && toNumber(a.interest_rate) > 0 ? ` · ${toNumber(a.interest_rate).toFixed(2)}% interest` : ''}
            </p>
          </div>
        )}
      </Link>
    </Card>
  )
}
