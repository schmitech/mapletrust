import { ArrowUpToLine, Eraser, Pause, Play } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { exportUrl } from '../api'
import { STATUS_COLOURS, fmtClock, fmtInt, fmtMs, statusClass } from '../format'
import type { RequestRecord } from '../types'
import { BUFFER_LIMIT } from '../useTelemetry'
import { ExportLinks, Panel, SearchBox, Select, buttonCls } from './Controls'

const RENDER_LIMIT = 300

const STATUS_TEXT: Record<string, string> = {
  '2xx': 'text-emerald-300 bg-emerald-500/12 border-emerald-500/30',
  '3xx': 'text-sky-300 bg-sky-500/12 border-sky-500/30',
  '4xx': 'text-amber-300 bg-amber-500/12 border-amber-500/30',
  '5xx': 'text-red-300 bg-red-500/15 border-red-500/35',
  other: 'text-ink-2 bg-panel-2 border-line-strong',
}

const METHOD_TEXT: Record<string, string> = {
  GET: 'text-sky-300',
  POST: 'text-emerald-300',
  PUT: 'text-amber-300',
  PATCH: 'text-amber-300',
  DELETE: 'text-red-300',
}

const all = { value: '', label: 'All' }
const uniq = (xs: string[]) => [...new Set(xs)].sort()

interface Props {
  requests: RequestRecord[]
  pausedAt: number | null
  onTogglePause: () => void
  clearedAt: number
  onClear: () => void
}

export function RequestTable({ requests, pausedAt, onTogglePause, clearedAt, onClear }: Props) {
  const [query, setQuery] = useState('')
  const [klass, setKlass] = useState('')
  const [method, setMethod] = useState('')
  const [role, setRole] = useState('')
  const [module, setModule] = useState('')
  const [follow, setFollow] = useState(true)
  const scroller = useRef<HTMLDivElement>(null)

  const paused = pausedAt !== null
  const newWhilePaused = paused ? requests.filter((r) => r.seq > pausedAt).length : 0

  const { rows, matched, inView, methods, modules } = useMemo(() => {
    const ceiling = pausedAt ?? Infinity
    const visible = requests.filter((r) => r.seq > clearedAt && r.seq <= ceiling)
    const q = query.trim().toLowerCase()
    const matches = visible.filter(
      (r) =>
        (!klass || statusClass(r.status) === klass) &&
        (!method || r.method === method) &&
        (!role || (role === 'none' ? !r.role : r.role === role)) &&
        (!module || r.module === module) &&
        (!q ||
          r.path.toLowerCase().includes(q) ||
          String(r.status).includes(q) ||
          r.method.toLowerCase().includes(q) ||
          r.module.toLowerCase().includes(q) ||
          (r.correlation_id ?? '').toLowerCase().includes(q)),
    )
    return {
      rows: matches.slice(-RENDER_LIMIT).reverse(),
      matched: matches.length,
      inView: visible.length,
      methods: uniq(requests.map((r) => r.method)),
      modules: uniq(requests.map((r) => r.module)),
    }
  }, [requests, pausedAt, clearedAt, query, klass, method, role, module])

  const newestSeq = rows[0]?.seq
  useEffect(() => {
    if (follow && scroller.current) scroller.current.scrollTop = 0
  }, [follow, newestSeq])

  const filtered = Boolean(query || klass || method || role || module)

  return (
    <Panel
      title="Live request activity"
      className="xl:flex-[1.75]"
      meta={
        <>
          {filtered ? `${fmtInt(matched)} matching of ${fmtInt(inView)}` : `${fmtInt(inView)} in view`}
          {matched > RENDER_LIMIT && ` · newest ${RENDER_LIMIT} shown`}
          {` · buffer ${fmtInt(BUFFER_LIMIT)} max`}
        </>
      }
      toolbar={
        <>
          <button
            type="button"
            onClick={onTogglePause}
            aria-pressed={paused}
            className={`${buttonCls} ${paused ? 'border-amber-500/50 text-amber-200' : ''}`}
          >
            {paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
            {paused ? 'Resume' : 'Pause'}
            {paused && newWhilePaused > 0 && (
              <span className="rounded bg-amber-400 px-1.5 text-xs font-bold text-slate-950 tabular-nums">{fmtInt(newWhilePaused)} new</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setFollow((f) => !f)}
            aria-pressed={follow}
            title="Keep the newest request in view"
            className={`${buttonCls} ${follow ? 'border-sky-500/50 text-sky-200' : ''}`}
          >
            <ArrowUpToLine className="size-4" aria-hidden="true" />
            Auto-scroll {follow ? 'on' : 'off'}
          </button>
          <button type="button" onClick={onClear} className={buttonCls} title="Clears this view only; server counters are unaffected">
            <Eraser className="size-4" aria-hidden="true" />
            Clear view
          </button>
          <ExportLinks label="Export sanitized request log" href={(fmt) => exportUrl('requests', fmt, clearedAt, 0)} />
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-3.5 py-2">
        <SearchBox value={query} onChange={setQuery} label="Search requests" placeholder="Path, status or correlation ID" />
        <Select
          label="Status"
          value={klass}
          onChange={setKlass}
          options={[all, ...['2xx', '3xx', '4xx', '5xx'].map((c) => ({ value: c, label: c }))]}
        />
        <Select label="Method" value={method} onChange={setMethod} options={[all, ...methods.map((m) => ({ value: m, label: m }))]} />
        <Select
          label="Role"
          value={role}
          onChange={setRole}
          options={[all, { value: 'customer', label: 'Customer' }, { value: 'admin', label: 'Admin' }, { value: 'none', label: 'Unauthenticated' }]}
        />
        <Select label="Module" value={module} onChange={setModule} options={[all, ...modules.map((m) => ({ value: m, label: m }))]} />
        {filtered && (
          <button
            type="button"
            className="text-xs font-medium text-sky-300 hover:underline"
            onClick={() => {
              setQuery('')
              setKlass('')
              setMethod('')
              setRole('')
              setModule('')
            }}
          >
            Reset filters
          </button>
        )}
      </div>

      <div
        ref={scroller}
        className="scroll-thin min-h-64 flex-1 overflow-auto"
        onScroll={(e) => {
          if (follow && e.currentTarget.scrollTop > 48) setFollow(false)
        }}
      >
        <table className="w-full table-fixed text-sm">
          <caption className="sr-only">Recent HTTP requests, newest first</caption>
          <thead className="sticky top-0 z-10 bg-panel-2 text-left text-xs font-semibold text-ink-3">
            <tr>
              <th scope="col" className="w-28 px-3.5 py-2">Time</th>
              <th scope="col" className="w-18 px-2 py-2">Method</th>
              <th scope="col" className="px-2 py-2">Path</th>
              <th scope="col" className="w-18 px-2 py-2">Status</th>
              <th scope="col" className="w-22 px-2 py-2 text-right">Duration</th>
              <th scope="col" className="w-26 px-2 py-2 pl-4">Module</th>
              <th scope="col" className="w-24 px-2 py-2">Role</th>
              <th scope="col" className="w-40 px-2 py-2 pr-3.5">Correlation ID</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/70">
            {rows.map((r) => {
              const c = statusClass(r.status)
              return (
                <tr key={r.seq} className="hover:bg-panel-2/70">
                  <td className="px-3.5 py-1.5 font-mono text-xs text-ink-2 tabular-nums">{fmtClock(r.timestamp)}</td>
                  <td className={`px-2 py-1.5 font-mono text-xs font-semibold ${METHOD_TEXT[r.method] ?? 'text-ink-2'}`}>{r.method}</td>
                  <td className="truncate px-2 py-1.5 font-mono text-[13px] text-ink" title={r.path}>
                    {r.path}
                  </td>
                  <td className="px-2 py-1">
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-1.5 font-mono text-xs font-semibold tabular-nums ${STATUS_TEXT[c]}`}
                      title={`Status class ${c}`}
                    >
                      <span className="size-1.5 rounded-full" style={{ backgroundColor: STATUS_COLOURS[c] }} aria-hidden="true" />
                      {r.status}
                    </span>
                  </td>
                  <td className="px-2 py-1.5 text-right text-xs text-ink-2 tabular-nums">{fmtMs(r.duration_ms)}</td>
                  <td className="truncate px-2 py-1.5 pl-4 text-xs text-ink-2">{r.module}</td>
                  <td className="px-2 py-1.5 text-xs">
                    {r.role ? (
                      <span className={r.role === 'admin' ? 'font-semibold text-violet-300' : 'text-ink'}>{r.role}</span>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </td>
                  <td className="truncate px-2 py-1.5 pr-3.5 font-mono text-xs text-ink-3" title={r.correlation_id ?? undefined}>
                    {r.correlation_id ?? '—'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {rows.length === 0 && (
          <p className="px-4 py-10 text-center text-sm text-ink-3">
            {inView === 0 ? 'Waiting for requests to the banking application…' : 'No requests match the current filters.'}
          </p>
        )}
      </div>
    </Panel>
  )
}
