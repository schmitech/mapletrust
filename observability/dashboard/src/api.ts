import type { Snapshot } from './types'

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...init })
  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const body = await res.json()
      if (body?.error?.message) message = body.error.message
    } catch {
      /* non-JSON error body */
    }
    throw new HttpError(res.status, message)
  }
  return res.json() as Promise<T>
}

export const api = {
  login: (password: string) =>
    request<{ authenticated: boolean }>('/obs/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    }),
  logout: () => request<{ authenticated: boolean }>('/obs/api/logout', { method: 'POST' }),
  session: () => request<{ authenticated: boolean }>('/obs/api/session'),
  snapshot: () => request<Snapshot>('/obs/api/snapshot'),
}

export function exportUrl(kind: 'requests' | 'events', fmt: 'csv' | 'json', afterRequest: number, afterEvent: number) {
  const q = new URLSearchParams({ kind, fmt, after_request: String(afterRequest), after_event: String(afterEvent) })
  return `/obs/api/export?${q}`
}
