/** Canadian English / CAD formatting helpers. Money arrives from the API as decimal strings. */

const cad = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' })
const cadSigned = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', signDisplay: 'exceptZero' })
const compact = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', notation: 'compact', maximumFractionDigits: 1 })

export const toNumber = (v: string | number | null | undefined): number => (v == null ? 0 : typeof v === 'number' ? v : parseFloat(v))

export const money = (v: string | number | null | undefined) => cad.format(toNumber(v))
export const moneySigned = (v: string | number | null | undefined) => cadSigned.format(toNumber(v))
export const moneyCompact = (v: string | number | null | undefined) => compact.format(toNumber(v))

export const date = (iso: string | null | undefined) =>
  iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric' }) : '—'

export const dateLong = (iso: string | null | undefined) =>
  iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' }) : '—'

export const dateTime = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString('en-CA', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : '—'

export const monthLabel = (yyyyMm: string) =>
  new Date(`${yyyyMm}-15T12:00:00`).toLocaleDateString('en-CA', { month: 'short', year: '2-digit' })

export const maskAccount = (n: string) => `••••${n.slice(-4)}`

export const accountLabel = (a: { nickname?: string | null; product_name: string; account_number: string }) =>
  `${a.nickname || a.product_name} ${maskAccount(a.account_number)}`

/** Today's date as YYYY-MM-DD in the browser's local time zone. */
export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const titleCase = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
export const sentenceCase = (s: string) => {
  const t = s.replace(/_/g, ' ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}
