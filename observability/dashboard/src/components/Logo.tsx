export function Logo({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#0B2545" />
      <path
        fill="#10b981"
        d="M16 4.5l2 4.6 3-1.2-.8 4.9 4.8-1.6-1.4 3.6 3.2 1.3-4.8 3.4.9 2.5-5.7-.9V27h-2.4v-5.9l-5.7.9.9-2.5L5.2 16.1l3.2-1.3L7 11.2l4.8 1.6-.8-4.9 3 1.2z"
      />
    </svg>
  )
}
