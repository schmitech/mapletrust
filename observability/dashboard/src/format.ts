const intFmt = new Intl.NumberFormat('en-CA')

export const fmtInt = (n: number) => intFmt.format(n)

export function fmtMs(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(2)} s`
  if (n >= 100) return `${Math.round(n)} ms`
  return `${n.toFixed(1)} ms`
}

export function fmtUptime(total: number): string {
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (v: number) => String(v).padStart(2, '0')
  return `${h > 0 ? `${h}:` : ''}${pad(m)}:${pad(s)}`
}

/** Local wall-clock time with milliseconds, e.g. 14:03:22.481 */
export function fmtClock(iso: string, ms = true): string {
  const d = new Date(iso)
  const base = d.toLocaleTimeString('en-CA', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
  return ms ? `${base}.${String(d.getMilliseconds()).padStart(3, '0')}` : base
}

export function statusClass(status: number): '2xx' | '3xx' | '4xx' | '5xx' | 'other' {
  if (status >= 200 && status < 300) return '2xx'
  if (status >= 300 && status < 400) return '3xx'
  if (status >= 400 && status < 500) return '4xx'
  if (status >= 500 && status < 600) return '5xx'
  return 'other'
}

export const STATUS_COLOURS: Record<string, string> = {
  '2xx': '#10b981',
  '3xx': '#0ea5e9',
  '4xx': '#f59e0b',
  '5xx': '#ef4444',
  other: '#7d8aa3',
}
