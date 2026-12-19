/** Thin client for the MapleTrust REST API (/api/v1). Cookies carry the
 * session; state-changing requests echo the mt_csrf cookie as X-CSRF-Token. */

export class ApiError extends Error {
  status: number
  code: string
  details?: { field?: string; message: string }[]
  requestId?: string

  constructor(status: number, code: string, message: string, details?: ApiError['details'], requestId?: string) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
    this.requestId = requestId
  }

  /** Field-level messages keyed by the last segment of the field path. */
  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {}
    for (const d of this.details ?? []) {
      if (d.field) out[d.field.split('.').pop() as string] = d.message.replace(/^Value error, /, '')
    }
    return out
  }
}

const BASE = '/api/v1'
type Query = Record<string, string | number | boolean | null | undefined>

function csrfToken(): string | undefined {
  return document.cookie
    .split('; ')
    .find((c) => c.startsWith('mt_csrf='))
    ?.split('=')[1]
}

export function buildQuery(query?: Query): string {
  if (!query) return ''
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v))
  }
  const s = params.toString()
  return s ? `?${s}` : ''
}

/** Listeners notified when the server reports the session is gone. */
const unauthorizedListeners = new Set<(code: string) => void>()
export function onUnauthorized(fn: (code: string) => void): () => void {
  unauthorizedListeners.add(fn)
  return () => unauthorizedListeners.delete(fn)
}

async function request<T>(method: string, path: string, body?: unknown, query?: Query): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (method !== 'GET') {
    const token = csrfToken()
    if (token) headers['X-CSRF-Token'] = token
  }
  let res: Response
  try {
    res = await fetch(`${BASE}${path}${buildQuery(query)}`, {
      method,
      headers,
      credentials: 'same-origin',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'network_error', 'Unable to reach MapleTrust. Check your connection and try again.')
  }
  if (res.status === 204) return undefined as T
  const isJson = res.headers.get('content-type')?.includes('application/json')
  const data = isJson ? await res.json() : undefined
  if (!res.ok) {
    const err = data?.error ?? {}
    const apiErr = new ApiError(
      res.status,
      err.code ?? 'http_error',
      err.message ?? `Request failed (${res.status}).`,
      err.details,
      data?.request_id ?? res.headers.get('x-request-id') ?? undefined,
    )
    if (res.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/admin/login')) {
      unauthorizedListeners.forEach((fn) => fn(apiErr.code))
    }
    throw apiErr
  }
  return data as T
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>('GET', path, undefined, query),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  del: <T = void>(path: string) => request<T>('DELETE', path),
}

/** Download a binary/CSV endpoint through fetch so the session cookie applies. */
export async function downloadFile(path: string, query?: Query, fallbackName = 'download'): Promise<void> {
  const res = await fetch(`${BASE}${path}${buildQuery(query)}`, { credentials: 'same-origin' })
  if (!res.ok) {
    let message = `Download failed (${res.status}).`
    try {
      message = (await res.json()).error.message
    } catch {
      /* non-JSON error */
    }
    if (res.status === 401) unauthorizedListeners.forEach((fn) => fn('not_authenticated'))
    throw new ApiError(res.status, 'download_failed', message)
  }
  const blob = await res.blob()
  const disposition = res.headers.get('content-disposition') ?? ''
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallbackName
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message
  return 'Something went wrong. Please try again.'
}
