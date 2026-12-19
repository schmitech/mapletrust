import { Check, KeyRound, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { Alert, Button, Card, CardBody, CardHeader, DescriptionList, ErrorState, Field, Input, PageHeader, Select, Skeleton, Toggle, cx, useToast } from '../../components/ui'
import { ApiError, api, errorMessage } from '../../lib/api'
import { dateLong, dateTime } from '../../lib/format'
import type { Profile } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { serverFieldErrors } from './components/shared'

const PROVINCES: [string, string][] = [
  ['AB', 'Alberta'], ['BC', 'British Columbia'], ['MB', 'Manitoba'], ['NB', 'New Brunswick'], ['NL', 'Newfoundland and Labrador'],
  ['NS', 'Nova Scotia'], ['NT', 'Northwest Territories'], ['NU', 'Nunavut'], ['ON', 'Ontario'], ['PE', 'Prince Edward Island'],
  ['QC', 'Quebec'], ['SK', 'Saskatchewan'], ['YT', 'Yukon'],
]
const PHONE_RE = /^\+?1?[ -]?\(?\d{3}\)?[ -]?\d{3}[ -]?\d{4}$/
const POSTAL_RE = /^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type ContactKey = 'email' | 'phone' | 'address_line1' | 'address_line2' | 'city' | 'province' | 'postal_code'
const CONTACT_KEYS: ContactKey[] = ['email', 'phone', 'address_line1', 'address_line2', 'city', 'province', 'postal_code']
const contactFrom = (p: Profile) => Object.fromEntries(CONTACT_KEYS.map((k) => [k, p[k] ?? ''])) as Record<ContactKey, string>

// ------------------------------------------------------------- Contact
function ContactForm({ profile, onSaved }: { profile: Profile; onSaved: (p: Profile) => void }) {
  const toast = useToast()
  const { refresh } = useAuth()
  const [values, setValues] = useState(() => contactFrom(profile))
  const [currentPassword, setCurrentPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const original = contactFrom(profile)
  const changed = CONTACT_KEYS.filter((k) => values[k].trim() !== original[k])
  const emailChanged = values.email.trim().toLowerCase() !== profile.email.toLowerCase()
  const set = (k: ContactKey) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [k]: e.target.value }))

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    const v = Object.fromEntries(CONTACT_KEYS.map((k) => [k, values[k].trim()])) as Record<ContactKey, string>
    const e: Record<string, string> = {}
    if (!EMAIL_RE.test(v.email)) e.email = 'Enter a valid email address.'
    if (!PHONE_RE.test(v.phone)) e.phone = 'Enter a 10-digit telephone number, e.g. (416) 555-0123.'
    if (v.address_line1.length < 3) e.address_line1 = 'Enter your street address.'
    if (v.city.length < 2) e.city = 'Enter your city.'
    if (!v.province) e.province = 'Select a province or territory.'
    if (!POSTAL_RE.test(v.postal_code)) e.postal_code = 'Enter a valid postal code, e.g. K1A 0B1.'
    if (emailChanged && !currentPassword) e.current_password = 'Enter your current password to change your email address.'
    setErrors(e)
    setFormError(null)
    if (Object.keys(e).length) return

    const body: Record<string, string | null> = {}
    for (const k of changed) body[k] = k === 'address_line2' ? v[k] || null : v[k]
    if (!emailChanged) delete body.email
    else body.current_password = currentPassword
    setSaving(true)
    try {
      const p = await api.patch<Profile>('/profile', body)
      onSaved(p)
      setValues(contactFrom(p))
      setCurrentPassword('')
      toast('success', 'Your contact details have been updated.')
      if (emailChanged) void refresh()
    } catch (err) {
      const fe = serverFieldErrors(err)
      if (err instanceof ApiError && err.code === 'invalid_current_password') setErrors({ current_password: err.message })
      else if (err instanceof ApiError && err.code === 'email_in_use') setErrors({ email: err.message })
      else if (Object.keys(fe).length) setErrors(fe)
      else setFormError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Email address" htmlFor="pf-email" required error={errors.email}>
          <Input id="pf-email" type="email" autoComplete="email" value={values.email} invalid={!!errors.email} onChange={set('email')} />
        </Field>
        <Field label="Telephone" htmlFor="pf-phone" required error={errors.phone}>
          <Input id="pf-phone" type="tel" autoComplete="tel" value={values.phone} invalid={!!errors.phone} onChange={set('phone')} />
        </Field>
        {emailChanged && (
          <div className="md:col-span-2">
            <Field label="Current password" htmlFor="pf-current" required error={errors.current_password} hint="Required to confirm a change to your email address.">
              <Input id="pf-current" type="password" autoComplete="current-password" value={currentPassword} invalid={!!errors.current_password} onChange={(e) => setCurrentPassword(e.target.value)} />
            </Field>
          </div>
        )}
        <Field label="Street address" htmlFor="pf-line1" required error={errors.address_line1}>
          <Input id="pf-line1" autoComplete="address-line1" maxLength={120} value={values.address_line1} invalid={!!errors.address_line1} onChange={set('address_line1')} />
        </Field>
        <Field label="Apartment, suite or unit (optional)" htmlFor="pf-line2" error={errors.address_line2}>
          <Input id="pf-line2" autoComplete="address-line2" maxLength={120} value={values.address_line2} invalid={!!errors.address_line2} onChange={set('address_line2')} />
        </Field>
        <Field label="City" htmlFor="pf-city" required error={errors.city}>
          <Input id="pf-city" autoComplete="address-level2" maxLength={60} value={values.city} invalid={!!errors.city} onChange={set('city')} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Province" htmlFor="pf-province" required error={errors.province}>
            <Select id="pf-province" autoComplete="address-level1" value={values.province} invalid={!!errors.province} onChange={set('province')}>
              <option value="">Select</option>
              {PROVINCES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </Select>
          </Field>
          <Field label="Postal code" htmlFor="pf-postal" required error={errors.postal_code}>
            <Input id="pf-postal" autoComplete="postal-code" className="uppercase" maxLength={7} value={values.postal_code} invalid={!!errors.postal_code} onChange={set('postal_code')} />
          </Field>
        </div>
      </div>
      {formError && <Alert tone="error">{formError}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" disabled={changed.length === 0 || saving} onClick={() => { setValues(original); setErrors({}); setCurrentPassword('') }}>Discard changes</Button>
        <Button type="submit" loading={saving} disabled={changed.length === 0}>Save changes</Button>
      </div>
    </form>
  )
}

// --------------------------------------------------------- Preferences
function PreferenceToggles<K extends string>({
  title,
  description,
  path,
  values,
  options,
  onSaved,
}: {
  title: string
  description: string
  path: string
  values: Record<K, boolean>
  options: { key: K; label: string; description: string }[]
  onSaved: (p: Profile) => void
}) {
  const toast = useToast()
  const [state, setState] = useState(values)
  const [saving, setSaving] = useState<K | null>(null)
  useEffect(() => setState(values), [values])

  const change = async (key: K, value: boolean) => {
    const prev = state
    const next = { ...state, [key]: value }
    setState(next)
    setSaving(key)
    try {
      onSaved(await api.put<Profile>(path, next))
      toast('success', `${title} updated.`)
    } catch (err) {
      setState(prev)
      toast('error', errorMessage(err))
    } finally {
      setSaving(null)
    }
  }

  return (
    <Card>
      <CardHeader title={title} description={description} />
      <CardBody className="divide-y divide-slate-100 py-1">
        {options.map((o) => (
          <Toggle key={o.key} label={o.label} description={o.description} checked={!!state[o.key]} disabled={saving !== null} onChange={(v) => change(o.key, v)} />
        ))}
      </CardBody>
    </Card>
  )
}

// ------------------------------------------------------------ Password
function PasswordForm({ email, onChanged }: { email: string; onChanged: () => void }) {
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverPolicy, setServerPolicy] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const local = email.split('@')[0].toLowerCase()
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(next)).length
  const rules = [
    { ok: next.length >= 12, label: 'At least 12 characters' },
    { ok: classes >= 3, label: 'At least three of: lowercase, uppercase, digits, symbols' },
    { ok: next.length > 0 && !(local.length >= 4 && next.toLowerCase().includes(local)), label: 'Does not contain your email name' },
    { ok: next.length > 0 && next === confirm, label: 'Confirmation matches' },
  ]

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    const e: Record<string, string> = {}
    if (!current) e.current_password = 'Enter your current password.'
    if (!rules.slice(0, 3).every((r) => r.ok)) e.new_password = 'The new password does not meet the requirements below.'
    if (next !== confirm) e.confirm = 'The passwords do not match.'
    setErrors(e)
    setServerPolicy([])
    if (Object.keys(e).length) return
    setSaving(true)
    try {
      const res = await api.post<{ message: string; other_sessions_signed_out: number }>('/auth/password', { current_password: current, new_password: next })
      toast('success', res.other_sessions_signed_out > 0 ? `${res.message} ${res.other_sessions_signed_out} other session${res.other_sessions_signed_out === 1 ? ' was' : 's were'} signed out.` : res.message)
      setCurrent('')
      setNext('')
      setConfirm('')
      onChanged()
    } catch (err) {
      if (err instanceof ApiError && err.code === 'invalid_current_password') setErrors({ current_password: err.message })
      else if (err instanceof ApiError && err.code === 'password_policy') {
        setErrors({ new_password: err.message })
        setServerPolicy((err.details ?? []).map((d) => d.message))
      } else setErrors({ form: errorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label="Current password" htmlFor="pw-current" required error={errors.current_password}>
        <Input id="pw-current" type="password" autoComplete="current-password" value={current} invalid={!!errors.current_password} onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <Field label="New password" htmlFor="pw-new" required error={errors.new_password}>
        <Input id="pw-new" type="password" autoComplete="new-password" maxLength={128} value={next} invalid={!!errors.new_password} onChange={(e) => setNext(e.target.value)} aria-describedby="pw-rules" />
      </Field>
      <Field label="Confirm new password" htmlFor="pw-confirm" required error={errors.confirm}>
        <Input id="pw-confirm" type="password" autoComplete="new-password" maxLength={128} value={confirm} invalid={!!errors.confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
      <ul id="pw-rules" className="space-y-1 rounded-lg bg-slate-50 px-4 py-3 text-[13px]" aria-label="Password requirements">
        {rules.map((r) => (
          <li key={r.label} className={cx('flex items-center gap-2', r.ok ? 'text-emerald-700' : 'text-slate-500')}>
            {r.ok ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <X className="h-3.5 w-3.5" aria-hidden="true" />}
            {r.label}
            <span className="sr-only">{r.ok ? '(met)' : '(not met)'}</span>
          </li>
        ))}
      </ul>
      {serverPolicy.length > 0 && (
        <Alert tone="error" title="Password not accepted">
          <ul className="list-disc pl-4">{serverPolicy.map((m) => <li key={m}>{m}</li>)}</ul>
        </Alert>
      )}
      {errors.form && <Alert tone="error">{errors.form}</Alert>}
      <p className="text-[12.5px] text-slate-500">Changing your password signs out your other active sessions.</p>
      <div className="flex justify-end">
        <Button type="submit" icon={<KeyRound className="h-4 w-4" />} loading={saving}>Change password</Button>
      </div>
    </form>
  )
}

// ---------------------------------------------------------------- Page
export default function ProfilePage() {
  const { data: p, error, reload, setData } = useApi(() => api.get<Profile>('/profile'), [])

  if (error) return <Card><ErrorState message={error} onRetry={reload} /></Card>
  if (!p)
    return (
      <div className="space-y-4" role="status" aria-label="Loading profile">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-6 xl:grid-cols-3"><Skeleton className="h-64" /><Skeleton className="h-64 xl:col-span-2" /></div>
      </div>
    )

  return (
    <div className="space-y-6">
      <PageHeader title="Profile and security" description="Manage your contact details, preferences and password." />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Personal information" description="Contact us to change your legal name or date of birth." />
            <CardBody className="py-1">
              <DescriptionList
                items={[
                  { label: 'Name', value: `${p.first_name} ${p.last_name}` },
                  { label: 'Date of birth', value: dateLong(p.date_of_birth) },
                  { label: 'Customer number', value: <span className="font-mono text-[13px]">{p.customer_number}</span> },
                  { label: 'Customer since', value: dateLong(p.customer_since) },
                ]}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Sign-in activity" />
            <CardBody className="py-1">
              <DescriptionList
                items={[
                  { label: 'Last sign-in', value: dateTime(p.last_login_at) },
                  { label: 'Password changed', value: p.password_changed_at ? dateTime(p.password_changed_at) : 'Not changed since enrolment' },
                ]}
              />
            </CardBody>
          </Card>
        </div>
        <Card className="xl:col-span-2">
          <CardHeader title="Contact details and mailing address" description="Statements and correspondence are sent to this address." />
          <CardBody>
            <ContactForm key={`${p.email}|${p.phone}|${p.address_line1}|${p.postal_code}`} profile={p} onSaved={setData} />
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <PreferenceToggles
          title="Communication preferences"
          description="How MapleTrust contacts you"
          path="/profile/communication-preferences"
          values={p.communication_preferences}
          onSaved={setData}
          options={[
            { key: 'email_notifications', label: 'Email notifications', description: 'Account activity and service updates by email' },
            { key: 'sms_notifications', label: 'Text message alerts', description: 'Time-sensitive alerts to your mobile phone' },
            { key: 'paper_statements', label: 'Paper statements', description: 'Mail monthly statements to your address' },
            { key: 'marketing_messages', label: 'Offers and promotions', description: 'Product news and personalised offers' },
          ]}
        />
        <PreferenceToggles
          title="Security alerts"
          description="Get notified about important account activity"
          path="/profile/security-preferences"
          values={p.security_preferences}
          onSaved={setData}
          options={[
            { key: 'login_alerts', label: 'Sign-in alerts', description: 'When someone signs in to your online banking' },
            { key: 'transfer_alerts', label: 'Transfer alerts', description: 'When money moves between your accounts' },
            { key: 'large_transaction_alerts', label: 'Large transaction alerts', description: 'When a large purchase or withdrawal posts' },
          ]}
        />
        <Card>
          <CardHeader title="Change password" />
          <CardBody>
            <PasswordForm email={p.email} onChanged={reload} />
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
