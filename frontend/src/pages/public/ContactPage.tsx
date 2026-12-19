import { CheckCircle2, Clock, CreditCard, Home, MapPin, Phone, Send } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Alert, Button, Card, CardBody, CardHeader, Field, Input, Select, Textarea } from '../../components/ui'
import { api, ApiError, errorMessage } from '../../lib/api'
import { linkButton, PageIntro } from './components/shared'

const TOPICS = ['General inquiry', 'Personal banking', 'Mortgages', 'Credit cards', 'Online banking', 'Feedback'] as const

interface Form {
  name: string
  email: string
  phone: string
  topic: string
  message: string
}
type Errors = Partial<Record<keyof Form, string>>

function validate(f: Form): Errors {
  const e: Errors = {}
  const name = f.name.trim()
  if (name.length < 2) e.name = 'Enter your full name.'
  else if (name.length > 120) e.name = 'Name must be 120 characters or fewer.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = 'Enter a valid email address.'
  if (f.phone.trim() && !/^[0-9+()\- ]{7,20}$/.test(f.phone.trim())) e.phone = 'Enter a valid phone number, for example 416-555-0123.'
  if (!TOPICS.includes(f.topic as (typeof TOPICS)[number])) e.topic = 'Choose a topic.'
  const msg = f.message.trim()
  if (msg.length < 10) e.message = 'Your message must be at least 10 characters.'
  else if (msg.length > 2000) e.message = 'Your message must be 2,000 characters or fewer.'
  return e
}

const CONTACTS = [
  { icon: Phone, title: 'Customer care', lines: ['1-888-555-0100', 'Monday to Friday, 8 a.m. – 8 p.m. ET', 'Saturday, 9 a.m. – 5 p.m. ET'] },
  { icon: CreditCard, title: 'Lost or stolen cards', lines: ['1-888-555-0199', 'Available 24 hours a day, 7 days a week'] },
  { icon: Home, title: 'Mortgage specialists', lines: ['1-888-555-0150', 'Monday to Friday, 9 a.m. – 6 p.m. ET'] },
]

export default function ContactPage() {
  const [params] = useSearchParams()
  const preset = params.get('topic') ?? ''
  const empty: Form = { name: '', email: '', phone: '', topic: TOPICS.includes(preset as (typeof TOPICS)[number]) ? preset : '', message: '' }
  const [form, setForm] = useState<Form>(empty)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState<{ reference: string; message: string } | null>(null)
  const successRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (success) successRef.current?.focus()
  }, [success])

  const set = (k: keyof Form) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }))
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    const v = validate(form)
    setErrors(v)
    if (Object.keys(v).length > 0) {
      document.getElementById(`contact-${Object.keys(v)[0]}`)?.focus()
      return
    }
    setSubmitting(true)
    try {
      const res = await api.post<{ reference: string; message: string }>('/public/contact', {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        topic: form.topic,
        message: form.message.trim(),
      })
      setSuccess(res)
      setForm(empty)
    } catch (err) {
      if (err instanceof ApiError && err.status === 422 && Object.keys(err.fieldErrors()).length > 0) {
        setErrors(err.fieldErrors() as Errors)
        setFormError('Please correct the highlighted fields.')
      } else if (err instanceof ApiError && err.status === 429) {
        setFormError('You have sent several messages in a short time. Please wait a minute and try again.')
      } else {
        setFormError(errorMessage(err))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <PageIntro eyebrow="Contact us" title="How can we help?">
        Send us a message and a MapleTrust representative will respond within two business days. Please do not include account numbers,
        passwords or card details in your message.
      </PageIntro>

      <section className="mx-auto grid max-w-7xl gap-6 px-6 py-10 lg:grid-cols-[1fr_360px]">
        <Card>
          {success ? (
            <CardBody className="py-10 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
              <h2 ref={successRef} tabIndex={-1} className="mt-3 text-xl font-semibold text-navy-900 focus:outline-none">Message received</h2>
              <p className="mt-2 text-slate-600">{success.message}</p>
              <div className="mx-auto mt-5 w-fit rounded-lg border border-slate-200 bg-slate-50 px-6 py-3">
                <p className="text-[12.5px] font-medium text-slate-500">Your reference number</p>
                <p className="tabular mt-0.5 text-lg font-semibold tracking-wide text-navy-900">{success.reference}</p>
              </div>
              <p className="mt-3 text-[13px] text-slate-500">Keep this reference for any follow-up with our team.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Button variant="secondary" onClick={() => setSuccess(null)}>Send another message</Button>
                <Link to="/" className={linkButton('primary')}>Return to home</Link>
              </div>
            </CardBody>
          ) : (
            <>
              <CardHeader title="Send us a message" description="Fields marked with an asterisk (*) are required." />
              <CardBody>
                <form className="space-y-5" onSubmit={onSubmit} noValidate>
                  {formError && <Alert tone="error">{formError}</Alert>}
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label="Full name" htmlFor="contact-name" error={errors.name} required>
                      <Input id="contact-name" autoComplete="name" maxLength={120} value={form.name} onChange={set('name')} invalid={!!errors.name} />
                    </Field>
                    <Field label="Email address" htmlFor="contact-email" error={errors.email} required>
                      <Input id="contact-email" type="email" autoComplete="email" maxLength={254} value={form.email} onChange={set('email')} invalid={!!errors.email} />
                    </Field>
                    <Field label="Phone number" htmlFor="contact-phone" error={errors.phone} hint="Optional">
                      <Input id="contact-phone" type="tel" autoComplete="tel" maxLength={20} value={form.phone} onChange={set('phone')} invalid={!!errors.phone} />
                    </Field>
                    <Field label="Topic" htmlFor="contact-topic" error={errors.topic} required>
                      <Select id="contact-topic" value={form.topic} onChange={set('topic')} invalid={!!errors.topic}>
                        <option value="">Select a topic</option>
                        {TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
                      </Select>
                    </Field>
                  </div>
                  <Field label="Message" htmlFor="contact-message" error={errors.message} hint={`${form.message.trim().length.toLocaleString('en-CA')} / 2,000 characters`} required>
                    <Textarea id="contact-message" rows={7} maxLength={2000} value={form.message} onChange={set('message')} invalid={!!errors.message} />
                  </Field>
                  <div className="flex justify-end">
                    <Button type="submit" loading={submitting} icon={<Send className="h-4 w-4" aria-hidden="true" />}>Send message</Button>
                  </div>
                </form>
              </CardBody>
            </>
          )}
        </Card>

        <div className="space-y-4">
          {CONTACTS.map(({ icon: Icon, title, lines }) => (
            <Card key={title} className="flex gap-3 p-5">
              <div className="h-fit rounded-lg bg-navy-50 p-2.5 text-navy-700"><Icon className="h-5 w-5" aria-hidden="true" /></div>
              <div>
                <h2 className="font-semibold text-slate-900">{title}</h2>
                <p className="tabular mt-0.5 text-[15px] font-medium text-navy-800">{lines[0]}</p>
                {lines.slice(1).map((l) => (
                  <p key={l} className="mt-0.5 flex items-center gap-1.5 text-[13px] text-slate-500">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {l}
                  </p>
                ))}
              </div>
            </Card>
          ))}
          <Card className="flex gap-3 p-5">
            <div className="h-fit rounded-lg bg-emerald-50 p-2.5 text-emerald-700"><MapPin className="h-5 w-5" aria-hidden="true" /></div>
            <div>
              <h2 className="font-semibold text-slate-900">Visit a branch</h2>
              <p className="mt-0.5 text-[13px] text-slate-600">Meet an advisor in person at one of our branches across Canada.</p>
              <Link to="/branches" className="mt-2 inline-block text-sm font-medium text-navy-800 hover:text-navy-600">Find a branch</Link>
            </div>
          </Card>
        </div>
      </section>
    </>
  )
}
