import { AlertTriangle } from 'lucide-react'
import { Link } from 'react-router'
import { Amount, Badge, cx, table } from '../../../components/ui'
import { dateTime, maskAccount, sentenceCase, toNumber } from '../../../lib/format'
import type { AdminTransactionRow } from '../../../lib/types'
import { Mono, THead } from './shared'

/** Transactions at or above this absolute amount (CAD) are flagged for review. */
export const LARGE_AMOUNT = 5000

export function TransactionTable({ rows, showReference = false }: { rows: AdminTransactionRow[]; showReference?: boolean }) {
  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <THead columns={['Posted', 'Customer', 'Account', 'Description', 'Category', 'Channel', ...(showReference ? ['Reference'] : []), '>Amount']} />
        <tbody>
          {rows.map((t) => {
            const large = Math.abs(toNumber(t.amount)) >= LARGE_AMOUNT
            return (
              <tr key={t.id} className={cx(table.tr, large && 'bg-amber-50/60 hover:bg-amber-50')}>
                <td className={cx(table.td, 'tabular text-slate-600')}>{dateTime(t.posted_at)}</td>
                <td className={table.td}>
                  <Link to={`/admin/customers/${t.customer_id}`} className="font-medium text-navy-800 hover:underline">{t.customer_name}</Link>
                </td>
                <td className={table.td}>
                  <span className="tabular">{maskAccount(t.account_number)}</span>
                  <span className="ml-1.5 text-[12px] text-slate-500">{sentenceCase(t.account_type)}</span>
                </td>
                <td className={cx(table.td, showReference ? 'max-w-[240px] truncate' : 'max-w-[320px] truncate')} title={t.description}>{t.description}</td>
                <td className={table.td}>{t.category}</td>
                <td className={table.td}><Badge>{t.channel === 'pos' ? 'Point of sale' : sentenceCase(t.channel)}</Badge></td>
                {showReference && <td className={table.td}><Mono value={t.reference} length={16} /></td>}
                <td className={cx(table.td, 'text-right')}>
                  <span className="inline-flex items-center gap-1.5">
                    {large && <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-label="Large transaction" />}
                    <Amount value={t.amount} />
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
