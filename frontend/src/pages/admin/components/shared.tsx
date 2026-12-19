import { Search, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { Badge, EmptyState, ErrorState, Skeleton, cx, table } from '../../../components/ui'
import { sentenceCase } from '../../../lib/format'

/** Filter values kept in the URL query string so links, refreshes and the
 * back button preserve the view. Changing any filter resets to page 1. */
export function useUrlFilters<K extends string>(keys: readonly K[]) {
  const [params, setParams] = useSearchParams()
  const values = Object.fromEntries(keys.map((k) => [k, params.get(k) ?? ''])) as Record<K, string>
  const page = Math.max(1, Number(params.get('page')) || 1)

  const update = (patch: Record<string, string>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v)
          else next.delete(k)
        }
        if (!('page' in patch)) next.delete('page')
        return next
      },
      { replace: true },
    )

  return {
    values,
    page,
    set: (patch: Partial<Record<K, string>>) => update(patch as Record<string, string>),
    setPage: (p: number) => update({ page: p > 1 ? String(p) : '' }),
    clear: () => update(Object.fromEntries(keys.map((k) => [k, '']))),
    active: keys.some((k) => values[k] !== ''),
  }
}

/** Search box that commits its value after the user pauses typing. */
export function SearchInput({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  useEffect(() => {
    if (text === value) return
    const t = setTimeout(() => onChange(text.trim()), 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])
  return (
    <div className={cx('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input
        type="search"
        value={text}
        maxLength={80}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="block h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/30"
      />
      {text && (
        <button type="button" onClick={() => { setText(''); onChange('') }} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700" aria-label="Clear search">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}

/** Horizontal bar of filter controls above a table. */
export function FilterBar({ children, onClear, showClear }: { children: ReactNode; onClear?: () => void; showClear?: boolean }) {
  return (
    <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 px-5 py-4">
      {children}
      {showClear && onClear && (
        <button type="button" onClick={onClear} className="h-10 px-2 text-[13px] font-medium text-navy-700 hover:text-navy-900 hover:underline">
          Clear filters
        </button>
      )}
    </div>
  )
}

/** Small labelled select used inside a FilterBar. */
export function FilterSelect({ label, value, onChange, options, allLabel = 'All', className }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; allLabel?: string; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1 block text-[12px] font-medium text-slate-500">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 pr-8 text-sm text-slate-900 shadow-sm focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/30"
      >
        <option value="">{allLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  )
}

export const toOptions = (values: readonly string[]) => values.map((v) => ({ value: v, label: sentenceCase(v) }))

/** Loading / error / empty handling around a data table. Keeps showing the
 * previous rows (dimmed) while a new page or filter is loading. */
export function TableState({ loading, error, onRetry, empty, emptyIcon, emptyTitle, emptyDescription, columns, children }: {
  loading: boolean
  error: string | null
  onRetry: () => void
  empty: boolean | undefined
  emptyIcon?: ReactNode
  emptyTitle: string
  emptyDescription?: string
  columns: number
  children: ReactNode
}) {
  if (error) return <ErrorState message={error} onRetry={onRetry} />
  if (empty === undefined) return <TableSkeleton columns={columns} />
  if (empty) return loading ? <TableSkeleton columns={columns} /> : <EmptyState icon={emptyIcon} title={emptyTitle} description={emptyDescription} />
  return <div className={cx('transition-opacity', loading && 'pointer-events-none opacity-60')} aria-busy={loading}>{children}</div>
}

export function TableSkeleton({ columns, rows = 8 }: { columns: number; rows?: number }) {
  return (
    <div className="space-y-3 px-5 py-5" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns }, (_, c) => <Skeleton key={c} className="h-4" />)}
        </div>
      ))}
    </div>
  )
}

/** Table header row from a list of labels; prefix a label with ">" to right-align it. */
export function THead({ columns }: { columns: string[] }) {
  return (
    <thead>
      <tr>
        {columns.map((c, i) => (
          <th key={i} scope="col" className={cx(table.th, c.startsWith('>') && 'text-right')}>{c.replace(/^>/, '')}</th>
        ))}
      </tr>
    </thead>
  )
}

export function SuccessBadge({ success }: { success: boolean }) {
  return <Badge tone={success ? 'emerald' : 'red'}>{success ? 'Success' : 'Failure'}</Badge>
}

const eventTones: Record<string, 'emerald' | 'red' | 'amber' | 'navy' | 'neutral' | 'blue'> = {
  login_success: 'emerald',
  login_failure: 'red',
  account_locked: 'red',
  logout: 'neutral',
  session_expired: 'amber',
  password_change: 'blue',
}

export function EventTypeBadge({ type }: { type: string }) {
  return <Badge tone={eventTones[type] ?? 'navy'}>{sentenceCase(type)}</Badge>
}

/** Monospace, truncated identifier (correlation id, UUID) with the full value on hover. */
export function Mono({ value, length = 12 }: { value: string | null | undefined; length?: number }) {
  if (!value) return <span className="text-slate-400">—</span>
  return (
    <span className="font-mono text-[12px] text-slate-600" title={value}>
      {value.length > length ? `${value.slice(0, length)}…` : value}
    </span>
  )
}

export const TICKET_STATUSES = ['open', 'in_progress', 'awaiting_customer', 'resolved', 'closed'] as const
export const PRIORITIES = ['low', 'normal', 'high'] as const

/** "1 customer" / "1,234 customers". */
export const countLabel = (n: number, singular: string, plural = `${singular}s`) => `${n.toLocaleString('en-CA')} ${n === 1 ? singular : plural}`
