import { useEffect, useRef, useState } from 'react'
import { HttpError, api } from './api'
import type { ConnectionState, EventRecord, Metrics, RequestRecord, SeriesPoint, StreamUpdate } from './types'

/** Client-side record cap; older records fall out of the buffer. */
export const BUFFER_LIMIT = 2000
const STALE_AFTER_MS = 8000

interface TelemetryState {
  metrics: Metrics | null
  series: SeriesPoint[]
  requests: RequestRecord[]
  events: EventRecord[]
}

const EMPTY: TelemetryState = { metrics: null, series: [], requests: [], events: [] }

function appendCapped<T extends { seq: number }>(list: T[], incoming: T[], after: number): T[] {
  const fresh = incoming.filter((r) => r.seq > after)
  if (fresh.length === 0) return list
  const next = list.concat(fresh)
  return next.length > BUFFER_LIMIT ? next.slice(next.length - BUFFER_LIMIT) : next
}

/**
 * Loads the server snapshot, then follows the server-sent event stream.
 * Everything shown comes from the server; nothing is synthesized client-side.
 */
export function useTelemetry(onUnauthorized: () => void) {
  const [state, setState] = useState<TelemetryState>(EMPTY)
  const [connection, setConnection] = useState<ConnectionState>('connecting')
  const unauthorized = useRef(onUnauthorized)
  unauthorized.current = onUnauthorized

  useEffect(() => {
    let disposed = false
    let source: EventSource | null = null
    let retryTimer: number | undefined
    let watchdog: number | undefined
    let lastMessage = 0
    let attempt = 0
    let reqCursor = 0
    let evtCursor = 0
    let lastUptime = -1

    const handleAuthError = (err: unknown) => {
      if (err instanceof HttpError && err.status === 401) {
        disposed = true
        unauthorized.current()
        return true
      }
      return false
    }

    const scheduleRetry = (fn: () => void) => {
      attempt += 1
      const delay = Math.min(2000 * attempt, 10000)
      window.clearTimeout(retryTimer)
      retryTimer = window.setTimeout(fn, delay)
    }

    // Full (re)synchronisation from the snapshot endpoint.
    const sync = async () => {
      if (disposed) return
      try {
        const snap = await api.snapshot()
        if (disposed) return
        reqCursor = snap.requests.at(-1)?.seq ?? 0
        evtCursor = snap.events.at(-1)?.seq ?? 0
        lastUptime = snap.metrics.uptime_seconds
        setState({ metrics: snap.metrics, series: snap.series, requests: snap.requests, events: snap.events })
        openStream()
      } catch (err) {
        if (handleAuthError(err) || disposed) return
        setConnection('disconnected')
        scheduleRetry(sync)
      }
    }

    const closeStream = () => {
      source?.close()
      source = null
      window.clearInterval(watchdog)
    }

    const onStreamFailure = () => {
      closeStream()
      if (disposed) return
      setConnection('reconnecting')
      scheduleRetry(async () => {
        try {
          await api.session()
          openStream()
        } catch (err) {
          if (handleAuthError(err) || disposed) return
          setConnection('disconnected')
          onStreamFailure()
        }
      })
    }

    const onUpdate = (ev: MessageEvent<string>) => {
      lastMessage = Date.now()
      let data: StreamUpdate
      try {
        data = JSON.parse(ev.data)
      } catch {
        return
      }
      // The API process restarted (telemetry is in-memory): start over.
      if (data.metrics.uptime_seconds < lastUptime) {
        closeStream()
        setState(EMPTY)
        void sync()
        return
      }
      lastUptime = data.metrics.uptime_seconds
      const prevReq = reqCursor
      const prevEvt = evtCursor
      reqCursor = Math.max(reqCursor, data.requests.at(-1)?.seq ?? 0)
      evtCursor = Math.max(evtCursor, data.events.at(-1)?.seq ?? 0)
      setState((s) => ({
        metrics: data.metrics,
        series: data.series ?? s.series,
        requests: appendCapped(s.requests, data.requests, prevReq),
        events: appendCapped(s.events, data.events, prevEvt),
      }))
      if (attempt !== 0) attempt = 0
      setConnection('live')
    }

    const openStream = () => {
      if (disposed) return
      closeStream()
      const q = new URLSearchParams({ after_request: String(reqCursor), after_event: String(evtCursor) })
      const es = new EventSource(`/obs/api/stream?${q}`)
      source = es
      lastMessage = Date.now()
      es.addEventListener('update', onUpdate as EventListener)
      // Manage reconnection ourselves so the cursors stay current and
      // an expired presenter session returns to the login screen.
      es.onerror = onStreamFailure
      watchdog = window.setInterval(() => {
        if (Date.now() - lastMessage > STALE_AFTER_MS) onStreamFailure()
      }, 2000)
    }

    void sync()
    return () => {
      disposed = true
      window.clearTimeout(retryTimer)
      closeStream()
    }
  }, [])

  return { ...state, connection }
}
