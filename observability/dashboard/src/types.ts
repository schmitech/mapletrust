export interface Metrics {
  uptime_seconds: number
  total_requests: number
  requests_per_second: number
  successful_requests: number
  client_errors: number
  server_errors: number
  avg_response_ms: number
  p95_response_ms: number
  active_sessions: number | null
  auth_successes: number
  auth_failures: number
  authz_denials: number
  rate_limit_events: number
  status_distribution: Record<string, number>
  top_modules: { module: string; count: number }[]
  event_counts: Record<string, number>
}

export interface SeriesPoint {
  t: string
  requests: number
  s2xx: number
  s3xx: number
  s4xx: number
  s5xx: number
  events: number
  avg_ms: number
  p95_ms: number
}

export interface RequestRecord {
  seq: number
  timestamp: string
  method: string
  path: string
  module: string
  status: number
  duration_ms: number
  correlation_id: string | null
  role: string | null
}

export type Severity = 'info' | 'warning' | 'error'

export interface EventRecord {
  seq: number
  timestamp: string
  type: string
  severity: Severity
  message: string
  correlation_id: string | null
  attributes: Record<string, unknown>
}

export interface Snapshot {
  metrics: Metrics
  series: SeriesPoint[]
  requests: RequestRecord[]
  events: EventRecord[]
}

export interface StreamUpdate {
  metrics: Metrics
  series: SeriesPoint[] | null
  requests: RequestRecord[]
  events: EventRecord[]
}

export type ConnectionState = 'connecting' | 'live' | 'reconnecting' | 'disconnected'
