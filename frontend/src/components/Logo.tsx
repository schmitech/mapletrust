/** Original minimalist maple-leaf mark for the fictional MapleTrust Financial. */
export function LogoMark({ className = 'h-8 w-8', tone = 'navy' }: { className?: string; tone?: 'navy' | 'light' }) {
  const bg = tone === 'navy' ? '#0B2545' : '#FFFFFF'
  const fg = tone === 'navy' ? '#FFFFFF' : '#0B2545'
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="7" fill={bg} />
      <path
        fill={fg}
        d="M16 4.5l2 4.6 3-1.2-.8 4.9 4.8-1.6-1.4 3.6 3.2 1.3-4.8 3.4.9 2.5-5.7-.9V27h-2.4v-5.9l-5.7.9.9-2.5L5.2 16.1l3.2-1.3L7 11.2l4.8 1.6-.8-4.9 3 1.2z"
      />
      <rect x="14.8" y="23" width="2.4" height="4" fill="#16946F" />
    </svg>
  )
}

export function Logo({ tone = 'navy', compact = false }: { tone?: 'navy' | 'light'; compact?: boolean }) {
  const text = tone === 'navy' ? 'text-navy-900' : 'text-white'
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark tone={tone} />
      {!compact && (
        <span className={`leading-tight ${text}`}>
          <span className="block text-[17px] font-semibold tracking-tight">MapleTrust</span>
          <span className={`block text-[10.5px] font-medium uppercase tracking-[0.14em] ${tone === 'navy' ? 'text-emerald-600' : 'text-emerald-100'}`}>
            Financial
          </span>
        </span>
      )}
    </span>
  )
}

export function DemoBadge({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-800 ${className}`}
      title="Demonstration environment — all data is synthetic"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
      Demo Environment
    </span>
  )
}
