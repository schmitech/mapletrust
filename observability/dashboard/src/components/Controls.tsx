import { Download, Search } from 'lucide-react'
import type { ReactNode } from 'react'

export const controlCls =
  'h-8 rounded-md border border-line-strong bg-canvas px-2 text-sm text-ink focus:border-sky-400 focus:outline-none'

export const buttonCls =
  'inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong px-2.5 text-sm font-medium text-ink-2 hover:bg-panel-2 hover:text-ink'

export function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <label className="flex items-center gap-1.5 text-xs font-medium text-ink-3">
      <span>{label}</span>
      <select className={controlCls} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

export function SearchBox({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${controlCls} w-64 pl-7 placeholder:text-ink-3`}
      />
    </div>
  )
}

export function ExportLinks({ label, href }: { label: string; href: (fmt: 'csv' | 'json') => string }) {
  return (
    <div className="flex items-center" role="group" aria-label={label}>
      <span className="mr-1.5 flex items-center gap-1 text-xs font-medium text-ink-3">
        <Download className="size-3.5" aria-hidden="true" />
        Export
      </span>
      {(['csv', 'json'] as const).map((fmt, i) => (
        <a
          key={fmt}
          href={href(fmt)}
          download
          className={`${buttonCls} h-7 px-2 text-xs uppercase ${i === 0 ? 'rounded-r-none' : '-ml-px rounded-l-none'}`}
          aria-label={`${label} as ${fmt.toUpperCase()}`}
        >
          {fmt}
        </a>
      ))}
    </div>
  )
}

export function Panel({ title, meta, toolbar, children, className = '' }: { title: string; meta?: ReactNode; toolbar: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={`flex min-h-0 min-w-0 flex-col rounded-lg border border-line bg-panel ${className}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-3.5 py-2.5">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {meta && <span className="text-xs text-ink-3 tabular-nums">{meta}</span>}
        <div className="ml-auto flex flex-wrap items-center gap-2">{toolbar}</div>
      </div>
      {children}
    </section>
  )
}
