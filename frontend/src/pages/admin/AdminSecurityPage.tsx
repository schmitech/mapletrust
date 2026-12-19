import { Check, Circle, Eye, EyeOff, KeyRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { Alert, Button, Card, CardBody, CardHeader, DescriptionList, Field, Input, PageHeader, cx, useToast } from '../../components/ui'
import { ApiError, api, errorMessage } from '../../lib/api'
import { dateTime } from '../../lib/format'

interface PasswordChangeResponse { message: string; other_sessions_signed_out: number }
type Fields = 'current_password' | 'new_password' | 'confirm'

function policyChecks(pw: string, email: string, current: string) {
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length
  const local = email.split('@')[0].toLowerCase()
  return [
    { label: 'At least 12 characters', ok: pw.length >= 12 && pw.length <= 128 },
    { label: 'Three of: lowercase, uppercase, digits, symbols', ok: classes >= 3 },
    { label: 'Does not contain your email name', ok: pw.length > 0 && !(local.length >= 4 && pw.toLowerCase().includes(local)) },
    { label: 'Different from your current password', ok: pw.length > 0 && pw !== current },
  ]
}

export default function AdminSecurityPage() {
  const { session } = useAuth()
  const toast = useToast()
  const [values, setValues] = useState<Record<Fields, string>>({ current_password: '', new_password: '', confirm: '' })
  const [errors, setErrors] = useState<Partial<Record<Fields, string>>>({})
  const [serverPolicy, setServerPolicy] = useState<string[]>([])
  const [formError, setFormError] = useState<string | null>(null)
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)

  const email = session?.user.email ?? ''
  const checks = policyChecks(values.new_password, email, values.current_password)
  const set = (k: Fields, v: string) => {
    setValues((s) => ({ ...s, [k]: v }))
    setErrors((e) => ({ ...e, [k]: undefined }))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const next: Partial<Record<Fields, string>> = {}
    if (!values.current_password) next.current_password = 'Enter your current password.'
    if (!values.new_password) next.new_password = 'Enter a new password.'
    else if (checks.some((c) => !c.ok)) next.new_password = 'The new password does not meet every requirement below.'
    if (!values.confirm) next.confirm = 'Re-enter the new password.'
    else if (values.confirm !== values.new_password) next.confirm = 'Passwords do not match.'
    setErrors(next)
    setServerPolicy([])
    setFormError(null)
    if (Object.keys(next).length) return

    setBusy(true)
    try {
      const res = await api.post<PasswordChangeResponse>('/auth/password', { current_password: values.current_password, new_password: values.new_password })
      setValues({ current_password: '', new_password: '', confirm: '' })
      toast('success', res.other_sessions_signed_out > 0
        ? `Password changed. ${res.other_sessions_signed_out} other session${res.other_sessions_signed_out === 1 ? ' was' : 's were'} signed out.`
        : 'Password changed.')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'invalid_current_password') {
        setErrors({ current_password: err.message })
      } else if (err instanceof ApiError && err.code === 'password_policy') {
        setErrors({ new_password: err.message })
        setServerPolicy((err.details ?? []).map((d) => d.message))
      } else {
        setFormError(errorMessage(err))
      }
    } finally {
      setBusy(false)
    }
  }

  const pwInput = (id: Fields, autoComplete: string) => (
    <Input id={id} type={show ? 'text' : 'password'} autoComplete={autoComplete} maxLength={128} value={values[id]} invalid={!!errors[id]} onChange={(e) => set(id, e.target.value)} />
  )

  return (
    <>
      <PageHeader eyebrow="Account" title="Password & security" description="Manage the credentials for your staff account." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Change password" description="Changing your password signs out every other session for your account." />
          <CardBody>
            <form onSubmit={submit} className="max-w-xl space-y-4" noValidate>
              {formError && <Alert tone="error">{formError}</Alert>}
              <Field label="Current password" htmlFor="current_password" required error={errors.current_password}>
                {pwInput('current_password', 'current-password')}
              </Field>
              <Field label="New password" htmlFor="new_password" required error={errors.new_password}>
                {pwInput('new_password', 'new-password')}
              </Field>
              <ul className="grid gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 text-[13px] sm:grid-cols-2" aria-label="Password requirements">
                {checks.map((c) => (
                  <li key={c.label} className={cx('flex items-center gap-2', c.ok ? 'text-emerald-700' : 'text-slate-600')}>
                    {c.ok ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Circle className="h-3 w-3 text-slate-400" aria-hidden="true" />}
                    {c.label}
                    <span className="sr-only">{c.ok ? '(met)' : '(not met)'}</span>
                  </li>
                ))}
              </ul>
              {serverPolicy.length > 0 && (
                <Alert tone="error" title="Password policy">
                  <ul className="list-disc pl-4">{serverPolicy.map((m) => <li key={m}>{m}</li>)}</ul>
                </Alert>
              )}
              <Field label="Confirm new password" htmlFor="confirm" required error={errors.confirm}>
                {pwInput('confirm', 'new-password')}
              </Field>
              <div className="flex items-center justify-between gap-4 pt-1">
                <button type="button" onClick={() => setShow((s) => !s)} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-navy-700 hover:underline">
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} {show ? 'Hide passwords' : 'Show passwords'}
                </button>
                <Button type="submit" loading={busy} icon={<KeyRound className="h-4 w-4" />}>Change password</Button>
              </div>
            </form>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Current session" />
          <CardBody className="py-1">
            <DescriptionList
              items={[
                { label: 'Signed in as', value: <span className="break-all">{email}</span> },
                { label: 'Name', value: session?.user.display_name ?? '—' },
                { label: 'Role', value: 'Administrator' },
                { label: 'Signed in', value: dateTime(session?.user.last_login_at) },
                { label: 'Idle timeout', value: session ? `${Math.round(session.idle_timeout_seconds / 60)} minutes` : '—' },
                { label: 'Session ends by', value: dateTime(session?.absolute_expires_at) },
              ]}
            />
          </CardBody>
        </Card>
      </div>
    </>
  )
}
