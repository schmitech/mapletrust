import { ArrowLeft, CreditCard, PiggyBank, Wallet } from 'lucide-react'
import { Link } from 'react-router'
import { ApiError } from '../../../lib/api'
import { money, toNumber } from '../../../lib/format'
import type { Account, AccountSummary, AccountType } from '../../../lib/types'

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  chequing: 'Chequing',
  savings: 'Savings',
  credit: 'Credit card',
}

export function AccountTypeIcon({ type, className = 'h-4 w-4' }: { type: AccountType; className?: string }) {
  const Icon = type === 'credit' ? CreditCard : type === 'savings' ? PiggyBank : Wallet
  return <Icon className={className} aria-hidden="true" />
}

export const accountName = (a: Pick<AccountSummary, 'nickname' | 'product_name'>) => a.nickname || a.product_name

/** Amount owed on a credit card (balances are stored negative when owing). */
export const balanceOwing = (a: Account) => Math.max(0, -toNumber(a.balance))

/** Option label used in account selectors. */
export const accountOption = (a: Account) =>
  `${accountName(a)} ••••${a.account_number.slice(-4)} — ${
    a.account_type === 'credit' ? `${money(balanceOwing(a))} owing` : `${money(a.available_balance)} available`
  }`

export function BackLink({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-navy-700 hover:text-navy-900 print:hidden">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {children}
    </Link>
  )
}

/** Validate a CAD amount entered as text. Returns an error message or null. */
export function amountError(value: string, max?: number, maxMessage?: string): string | null {
  const v = value.trim()
  if (!v) return 'Enter an amount.'
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return 'Enter a valid amount, e.g. 125.00.'
  const n = parseFloat(v)
  if (n <= 0) return 'Amount must be greater than $0.00.'
  if (n > 100000) return 'The maximum amount is $100,000.00.'
  if (max !== undefined && n > max) return maxMessage ?? `Amount cannot exceed ${money(max)}.`
  return null
}

/** Field errors from a 4xx ApiError, keyed by field name. */
export const serverFieldErrors = (err: unknown): Record<string, string> => (err instanceof ApiError ? err.fieldErrors() : {})
