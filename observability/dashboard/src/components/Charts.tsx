import type { ReactNode } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts'
import { STATUS_COLOURS, fmtClock, fmtInt, fmtMs, statusClass } from '../format'
import type { Metrics, SeriesPoint } from '../types'

const GRID = '#1e2b45'
const TICK = { fill: '#7d8aa3', fontSize: 12 }
const PANEL = '#0d1526'
const LAT_AVG = '#38bdf8'
const LAT_P95 = '#c084fc'
const EVENTS = '#a78bfa'
const MODULES = '#818cf8'

interface LegendItem {
  label: string
  colour: string
  line?: boolean
}

function ChartCard({
  title,
  legend,
  empty,
  children,
  className = '',
}: {
  title: string
  legend?: LegendItem[]
  empty?: string | false
  children: ReactNode
  className?: string
}) {
  return (
    <section aria-label={title} className={`flex min-w-0 flex-col rounded-lg border border-line bg-panel px-3.5 pt-3 pb-2 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {legend && (
          <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
            {legend.map((l) => (
              <li key={l.label} className="flex items-center gap-1.5">
                <span
                  className={l.line ? 'h-0.5 w-3.5 rounded-full' : 'size-2.5 rounded-[3px]'}
                  style={{ backgroundColor: l.colour }}
                  aria-hidden="true"
                />
                {l.label}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="relative mt-2 min-h-0 flex-1">
        {children}
        {empty && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-ink-3">{empty}</p>
        )}
      </div>
    </section>
  )
}

type TipProps = TooltipContentProps<number, string> & { valueFormat?: (v: number) => string; labelFormat?: (l: string) => string }

function ChartTooltip({ active, payload, label, valueFormat = fmtInt, labelFormat }: TipProps) {
  if (!active || !payload?.length) return null
  const items = payload.filter((p) => p.value !== null && p.value !== undefined)
  return (
    <div className="rounded-md border border-line-strong bg-canvas/95 px-3 py-2 text-xs shadow-xl">
      <p className="mb-1 font-semibold text-ink">{labelFormat ? labelFormat(String(label)) : String(label)}</p>
      {items.length === 0 && <p className="text-ink-3">No requests in this interval</p>}
      {items.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-2 text-ink-2">
          <span className="size-2 rounded-sm" style={{ backgroundColor: p.color }} aria-hidden="true" />
          <span>{p.name}</span>
          <span className="ml-auto pl-3 font-semibold tabular-nums text-ink">{valueFormat(Number(p.value))}</span>
        </p>
      ))}
    </div>
  )
}

const timeTick = (t: string) => fmtClock(t, false).slice(0, 5)
const timeLabel = (t: string) => `${fmtClock(t, false)} (5 s interval)`

const CLASS_KEYS = [
  { key: 's2xx', label: '2xx', colour: STATUS_COLOURS['2xx'] },
  { key: 's3xx', label: '3xx', colour: STATUS_COLOURS['3xx'] },
  { key: 's4xx', label: '4xx', colour: STATUS_COLOURS['4xx'] },
  { key: 's5xx', label: '5xx', colour: STATUS_COLOURS['5xx'] },
] as const

function TimeAxis() {
  return <XAxis dataKey="t" tickFormatter={timeTick} tick={TICK} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={36} />
}

export function Charts({ metrics, series }: { metrics: Metrics | null; series: SeriesPoint[] }) {
  const anyRequests = series.some((p) => p.requests > 0)
  const anyEvents = series.some((p) => p.events > 0)
  const statusData = Object.entries(metrics?.status_distribution ?? {}).map(([code, count]) => ({
    code,
    count,
    colour: STATUS_COLOURS[statusClass(Number(code))],
  }))
  const modules = metrics?.top_modules ?? []
  // Intervals without requests have no latency: leave a gap rather than plotting 0 ms.
  const latency = series.map((p) => (p.requests ? p : { ...p, avg_ms: null, p95_ms: null }))
  const yAxis = <YAxis tick={TICK} tickLine={false} axisLine={false} width={36} allowDecimals={false} />

  return (
    <div className="grid shrink-0 grid-cols-1 gap-2.5 md:grid-cols-2 2xl:grid-cols-[1.5fr_1.15fr_1.15fr_0.9fr_0.9fr] [&>section]:h-60">
      <ChartCard
        title="Request activity · last 5 min"
        legend={CLASS_KEYS.map((c) => ({ label: c.label, colour: c.colour }))}
        empty={!anyRequests && 'No requests in this window'}
        className="md:col-span-2 2xl:col-span-1"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={series} margin={{ top: 4, right: 4, bottom: 0, left: -8 }} barCategoryGap={1}>
            <CartesianGrid stroke={GRID} vertical={false} />
            {TimeAxis()}
            {yAxis}
            <Tooltip
              cursor={{ fill: 'rgba(148,163,184,0.08)' }}
              content={(p) => <ChartTooltip {...(p as TipProps)} labelFormat={timeLabel} />}
              isAnimationActive={false}
            />
            {CLASS_KEYS.map((c) => (
              <Bar key={c.key} dataKey={c.key} name={c.label} stackId="s" fill={c.colour} stroke={PANEL} strokeWidth={1} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Response latency"
        legend={[
          { label: 'Average', colour: LAT_AVG, line: true },
          { label: 'P95', colour: LAT_P95, line: true },
        ]}
        empty={!anyRequests && 'No requests in this window'}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={latency} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            {TimeAxis()}
            <YAxis tick={TICK} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => `${v} ms`} />
            <Tooltip
              cursor={{ stroke: '#2b3b5c' }}
              content={(p) => <ChartTooltip {...(p as TipProps)} labelFormat={timeLabel} valueFormat={fmtMs} />}
              isAnimationActive={false}
            />
            <Line dataKey="avg_ms" name="Average" stroke={LAT_AVG} strokeWidth={2} dot={{ r: 2.5, strokeWidth: 0, fill: LAT_AVG }} isAnimationActive={false} />
            <Line dataKey="p95_ms" name="P95" stroke={LAT_P95} strokeWidth={2} dot={{ r: 2.5, strokeWidth: 0, fill: LAT_P95 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Application events · per 5 s" empty={!anyEvents && 'No application events in this window'}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={series} margin={{ top: 4, right: 4, bottom: 0, left: -8 }} barCategoryGap={1}>
            <CartesianGrid stroke={GRID} vertical={false} />
            {TimeAxis()}
            {yAxis}
            <Tooltip
              cursor={{ fill: 'rgba(148,163,184,0.08)' }}
              content={(p) => <ChartTooltip {...(p as TipProps)} labelFormat={timeLabel} />}
              isAnimationActive={false}
            />
            <Bar dataKey="events" name="Events" fill={EVENTS} radius={[2, 2, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="HTTP status distribution" empty={statusData.length === 0 && 'No requests yet'}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={statusData} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }} barCategoryGap={4}>
            <CartesianGrid stroke={GRID} horizontal={false} />
            <XAxis type="number" tick={TICK} tickLine={false} axisLine={false} allowDecimals={false} />
            <YAxis type="category" dataKey="code" interval={0} tick={{ ...TICK, fill: '#aab6cb' }} tickLine={false} axisLine={false} width={36} />
            <Tooltip
              cursor={{ fill: 'rgba(148,163,184,0.08)' }}
              content={(p) => <ChartTooltip {...(p as TipProps)} labelFormat={(l) => `HTTP ${l}`} />}
              isAnimationActive={false}
            />
            <Bar dataKey="count" name="Requests" radius={[0, 3, 3, 0]} maxBarSize={18} isAnimationActive={false}>
              {statusData.map((d) => (
                <Cell key={d.code} fill={d.colour} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Most accessed modules" empty={modules.length === 0 && 'No requests yet'}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={modules} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }} barCategoryGap={4}>
            <CartesianGrid stroke={GRID} horizontal={false} />
            <XAxis type="number" tick={TICK} tickLine={false} axisLine={false} allowDecimals={false} />
            <YAxis type="category" dataKey="module" interval={0} tick={{ ...TICK, fill: '#aab6cb' }} tickLine={false} axisLine={false} width={78} />
            <Tooltip
              cursor={{ fill: 'rgba(148,163,184,0.08)' }}
              content={(p) => <ChartTooltip {...(p as TipProps)} />}
              isAnimationActive={false}
            />
            <Bar dataKey="count" name="Requests" fill={MODULES} radius={[0, 3, 3, 0]} maxBarSize={18} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  )
}
