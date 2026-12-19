import { CircleAlert, Eraser, Info, OctagonAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { exportUrl } from '../api'
import { fmtClock, fmtInt } from '../format'
import type { EventRecord, Severity } from '../types'
import { ExportLinks, Panel, Select, buttonCls } from './Controls'

const RENDER_LIMIT = 200

const CATEGORIES: { value: string; label: string }[] = [
  { value: 'auth', label: 'Authentication' },
  { value: 'session', label: 'Sessions' },
  { value: 'authz', label: 'Authorization' },
  { value: 'validation', label: 'Validation' },
  { value: 'rate_limit', label: 'Rate limiting' },
  { value: 'app', label: 'Application exceptions' },
  { value: 'admin', label: 'Administrative actions' },
  { value: 'business', label: 'Business activity' },
]

const SEVERITY: Record<Severity, { icon: typeof Info; bar: string; icon_cls: string; label: string }> = {
  info: { icon: Info, bar: 'bg-sky-500/70', icon_cls: 'text-sky-300', label: 'Info' },
  warning: { icon: CircleAlert, bar: 'bg-amber-400', icon_cls: 'text-amber-300', label: 'Warning' },
  error: { icon: OctagonAlert, bar: 'bg-red-500', icon_cls: 'text-red-300', label: 'Error' },
}

const category = (type: string) => type.split('.')[0]

function fmtAttr(v: unknown): string {
  const s = typeof v === 'string' ? v : JSON.stringify(v)
  return s.length > 60 ? `${s.slice(0, 59)}…` : s
}

interface Props {
  events: EventRecord[]
  clearedAt: number
  onClear: () => void
}

export function EventsFeed({ events, clearedAt, onClear }: Props) {
  const [cat, setCat] = useState('')
  const [sev, setSev] = useState('')

  const { rows, matched, inView } = useMemo(() => {
    const visible = events.filter((e) => e.seq > clearedAt)
    const matches = visible.filter((e) => (!cat || category(e.type) === cat) && (!sev || e.severity === sev))
    return { rows: matches.slice(-RENDER_LIMIT).reverse(), matched: matches.length, inView: visible.length }
  }, [events, clearedAt, cat, sev])

  return (
    <Panel
      title="Application events"
      className="xl:flex-1"
      meta={cat || sev ? `${fmtInt(matched)} of ${fmtInt(inView)}` : `${fmtInt(inView)} in view`}
      toolbar={
        <>
          <button type="button" onClick={onClear} className={buttonCls} title="Clears this view only; server counters are unaffected">
            <Eraser className="size-4" aria-hidden="true" />
            Clear
          </button>
          <ExportLinks label="Export sanitized event log" href={(fmt) => exportUrl('events', fmt, 0, clearedAt)} />
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-3.5 py-2">
        <Select label="Category" value={cat} onChange={setCat} options={[{ value: '', label: 'All categories' }, ...CATEGORIES]} />
        <Select
          label="Severity"
          value={sev}
          onChange={setSev}
          options={[{ value: '', label: 'All' }, ...(['info', 'warning', 'error'] as const).map((s) => ({ value: s, label: SEVERITY[s].label }))]}
        />
      </div>
      <ol className="scroll-thin min-h-64 flex-1 divide-y divide-line/70 overflow-auto" aria-label="Application events, newest first">
        {rows.map((e) => {
          const s = SEVERITY[e.severity] ?? SEVERITY.info
          const attrs = Object.entries(e.attributes ?? {}).slice(0, 5)
          return (
            <li key={e.seq} className="relative py-2 pr-3.5 pl-5 hover:bg-panel-2/70">
              <span className={`absolute top-2 bottom-2 left-2 w-1 rounded-full ${s.bar}`} aria-hidden="true" />
              <div className="flex items-center gap-2">
                <s.icon className={`size-4 shrink-0 ${s.icon_cls}`} aria-label={s.label} />
                <span className="truncate font-mono text-[13px] font-semibold text-ink">{e.type}</span>
                <time className="ml-auto shrink-0 font-mono text-xs text-ink-3 tabular-nums" dateTime={e.timestamp}>
                  {fmtClock(e.timestamp)}
                </time>
              </div>
              <p className="mt-0.5 text-sm text-ink-2">{e.message}</p>
              {(attrs.length > 0 || e.correlation_id) && (
                <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                  {attrs.map(([k, v]) => (
                    <span key={k} className="max-w-full truncate rounded border border-line bg-canvas px-1.5 py-px font-mono text-ink-2">
                      <span className="text-ink-3">{k}=</span>
                      {fmtAttr(v)}
                    </span>
                  ))}
                  {e.correlation_id && (
                    <span className="truncate font-mono text-ink-3" title={e.correlation_id}>
                      cid {e.correlation_id.slice(0, 12)}
                    </span>
                  )}
                </div>
              )}
            </li>
          )
        })}
        {rows.length === 0 && (
          <li className="px-4 py-10 text-center text-sm text-ink-3">
            {inView === 0 ? 'No application events recorded yet.' : 'No events match the current filters.'}
          </li>
        )}
      </ol>
    </Panel>
  )
}
