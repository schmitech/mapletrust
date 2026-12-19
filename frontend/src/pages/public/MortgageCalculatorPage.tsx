import { Calculator, Info } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Alert, Button, Card, CardBody, CardHeader, ErrorState, Field, Input, Select, Spinner, cx, table } from '../../components/ui'
import { api, errorMessage } from '../../lib/api'
import { money, moneyCompact, toNumber } from '../../lib/format'
import type { MortgageResult } from '../../lib/types'
import { PageIntro } from './components/shared'

const FREQUENCIES = [
  { value: 'monthly', label: 'Monthly', noun: 'monthly payment' },
  { value: 'semi_monthly', label: 'Semi-monthly', noun: 'semi-monthly payment' },
  { value: 'biweekly', label: 'Bi-weekly', noun: 'bi-weekly payment' },
  { value: 'accelerated_biweekly', label: 'Accelerated bi-weekly', noun: 'accelerated bi-weekly payment' },
  { value: 'weekly', label: 'Weekly', noun: 'weekly payment' },
  { value: 'accelerated_weekly', label: 'Accelerated weekly', noun: 'accelerated weekly payment' },
] as const

const AMORTIZATIONS = [5, 10, 15, 20, 25, 30]

interface Form {
  price: string
  down: string
  rate: string
  years: string
  frequency: string
}
type Errors = Partial<Record<keyof Form, string>>

function validate(f: Form): Errors {
  const e: Errors = {}
  const price = Number(f.price)
  const down = Number(f.down)
  const rate = Number(f.rate)
  if (f.price.trim() === '' || !Number.isFinite(price)) e.price = 'Enter the purchase price.'
  else if (price <= 10_000) e.price = 'Purchase price must be more than $10,000.'
  else if (price > 20_000_000) e.price = 'Purchase price cannot exceed $20,000,000.'
  if (f.down.trim() === '' || !Number.isFinite(down)) e.down = 'Enter your down payment.'
  else if (down < 0) e.down = 'Down payment cannot be negative.'
  else if (!e.price && down >= price) e.down = 'Down payment must be less than the purchase price.'
  if (f.rate.trim() === '' || !Number.isFinite(rate)) e.rate = 'Enter an interest rate.'
  else if (rate <= 0 || rate > 25) e.rate = 'Enter a rate greater than 0% and up to 25%.'
  return e
}

export default function MortgageCalculatorPage() {
  const [params] = useSearchParams()
  const initialRate = Number(params.get('rate'))
  const [form, setForm] = useState<Form>({
    price: '650000',
    down: '130000',
    rate: initialRate > 0 && initialRate <= 25 ? String(initialRate) : '4.79',
    years: '25',
    frequency: 'monthly',
  })
  const [result, setResult] = useState<MortgageResult | null>(null)
  const [requestError, setRequestError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const seq = useRef(0)

  const errors = validate(form)
  const valid = Object.keys(errors).length === 0

  const calculate = useCallback(async (f: Form) => {
    const id = ++seq.current
    setLoading(true)
    setRequestError(null)
    try {
      const r = await api.get<MortgageResult>('/public/mortgage-calculator', {
        price: f.price,
        down_payment: f.down,
        rate: f.rate,
        amortization_years: f.years,
        frequency: f.frequency,
      })
      if (id === seq.current) setResult(r)
    } catch (err) {
      if (id === seq.current) {
        setResult(null)
        setRequestError(errorMessage(err))
      }
    } finally {
      if (id === seq.current) setLoading(false)
    }
  }, [])

  // Recalculate automatically shortly after the inputs settle.
  useEffect(() => {
    if (!valid) return
    const t = setTimeout(() => void calculate(form), 450)
    return () => clearTimeout(t)
  }, [form, valid, calculate])

  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (valid) void calculate(form)
  }

  const price = Number(form.price)
  const downPct = price > 0 && Number.isFinite(Number(form.down)) ? (Number(form.down) / price) * 100 : 0
  const freq = FREQUENCIES.find((f) => f.value === form.frequency) ?? FREQUENCIES[0]
  const ok = result && result.errors.length === 0 && result.payment != null

  const chartData = ok
    ? [{ year: 0, balance: toNumber(result.total_principal) }, ...result.schedule.map((s) => ({ year: s.year, balance: toNumber(s.ending_balance) }))]
    : []

  return (
    <>
      <PageIntro eyebrow="Mortgages" title="Mortgage payment calculator">
        Estimate your mortgage payment, mortgage default insurance and the interest you would pay over the amortization period.
      </PageIntro>

      <section className="mx-auto grid max-w-7xl gap-6 px-6 py-10 lg:grid-cols-[380px_1fr]">
        {/* Inputs */}
        <Card className="h-fit">
          <CardHeader title="Your mortgage details" />
          <CardBody>
            <form className="space-y-4" onSubmit={onSubmit} noValidate>
              <Field label="Purchase price (CAD)" htmlFor="mc-price" error={errors.price} required>
                <Input id="mc-price" type="number" inputMode="decimal" min={10000} step={1000} value={form.price} onChange={set('price')} invalid={!!errors.price} />
              </Field>
              <Field
                label="Down payment (CAD)"
                htmlFor="mc-down"
                error={errors.down}
                hint={`${downPct.toFixed(1)}% of the purchase price${downPct < 20 ? ' — default insurance required below 20%' : ''}`}
                required
              >
                <Input id="mc-down" type="number" inputMode="decimal" min={0} step={1000} value={form.down} onChange={set('down')} invalid={!!errors.down} />
              </Field>
              <Field label="Annual interest rate (%)" htmlFor="mc-rate" error={errors.rate} required>
                <Input id="mc-rate" type="number" inputMode="decimal" min={0.01} max={25} step={0.01} value={form.rate} onChange={set('rate')} invalid={!!errors.rate} />
              </Field>
              <Field label="Amortization period" htmlFor="mc-years">
                <Select id="mc-years" value={form.years} onChange={set('years')}>
                  {AMORTIZATIONS.map((y) => <option key={y} value={y}>{y} years</option>)}
                </Select>
              </Field>
              <Field label="Payment frequency" htmlFor="mc-freq">
                <Select id="mc-freq" value={form.frequency} onChange={set('frequency')}>
                  {FREQUENCIES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                </Select>
              </Field>
              <Button type="submit" className="w-full" loading={loading} disabled={!valid} icon={<Calculator className="h-4 w-4" aria-hidden="true" />}>
                Calculate
              </Button>
            </form>
          </CardBody>
        </Card>

        {/* Results */}
        <div className="min-w-0 space-y-6" aria-live="polite" aria-busy={loading}>
          {!valid ? (
            <Card><CardBody><Alert tone="info" title="Complete your details">Correct the highlighted fields to see your estimate.</Alert></CardBody></Card>
          ) : requestError ? (
            <Card><ErrorState message={requestError} onRetry={() => void calculate(form)} /></Card>
          ) : !result ? (
            <Card><div className="flex min-h-[240px] items-center justify-center gap-3 text-sm text-slate-500" role="status"><Spinner /> Calculating…</div></Card>
          ) : result.errors.length > 0 ? (
            <Alert tone="warning" title="We can't calculate this mortgage">
              <ul className="list-disc space-y-0.5 pl-4">
                {result.errors.map((e) => <li key={e}>{e}</li>)}
              </ul>
            </Alert>
          ) : ok ? (
            <>
              <Card className={cx('transition-opacity', loading && 'opacity-60')}>
                <div className="grid gap-6 p-6 md:grid-cols-[1fr_2fr]">
                  <div className="rounded-lg bg-navy-900 p-5 text-white">
                    <p className="text-[13px] font-medium text-slate-300">Estimated {freq.noun}</p>
                    <p className="tabular mt-1 text-3xl font-semibold">{money(result.payment)}</p>
                    <p className="mt-2 text-[13px] text-slate-300">
                      Paid off in {result.payoff_years} years{result.payoff_years != null && result.payoff_years < Number(form.years) ? ' with accelerated payments' : ''}
                    </p>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                    {[
                      ['Mortgage before insurance', money(result.mortgage_amount)],
                      ['Default insurance premium', toNumber(result.insurance_premium) > 0 ? money(result.insurance_premium) : 'Not required'],
                      ['Total mortgage', money(result.total_principal)],
                      ['Total interest', money(result.total_interest)],
                      ['Total of all payments', money(result.total_cost)],
                      ['Payments per year', String(result.payments_per_year)],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-[12.5px] text-slate-500">{label}</dt>
                        <dd className="tabular mt-0.5 text-lg font-semibold text-slate-900">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </Card>

              <Card>
                <CardHeader title="Mortgage balance over time" description="Remaining balance at the end of each year" />
                <CardBody>
                  <div className="h-72" role="img" aria-label={`Mortgage balance declining from ${money(result.total_principal)} to zero over ${result.payoff_years} years`}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData} margin={{ top: 8, right: 16, bottom: 4, left: 8 }}>
                        <CartesianGrid stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="year" tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} label={{ value: 'Year', position: 'insideBottomRight', offset: -2, fontSize: 12, fill: '#64748b' }} />
                        <YAxis tickFormatter={(v) => moneyCompact(Number(v))} tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={false} width={72} />
                        <Tooltip formatter={(v) => [money(Number(v)), 'Balance']} labelFormatter={(l) => `End of year ${l}`} />
                        <Area type="monotone" dataKey="balance" stroke="#0b2545" strokeWidth={2} fill="#dfe7f3" fillOpacity={0.8} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardBody>
              </Card>

              <Card>
                <CardHeader title="Yearly amortization schedule" />
                <div className={cx(table.wrap, 'max-h-[420px] overflow-y-auto')}>
                  <table className={table.table}>
                    <thead className="sticky top-0 bg-white">
                      <tr>
                        <th scope="col" className={table.th}>Year</th>
                        <th scope="col" className={cx(table.th, 'text-right')}>Principal paid</th>
                        <th scope="col" className={cx(table.th, 'text-right')}>Interest paid</th>
                        <th scope="col" className={cx(table.th, 'text-right')}>Ending balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.schedule.map((s) => (
                        <tr key={s.year} className={table.tr}>
                          <td className={table.td}>{s.year}</td>
                          <td className={cx(table.td, 'tabular text-right')}>{money(s.principal_paid)}</td>
                          <td className={cx(table.td, 'tabular text-right')}>{money(s.interest_paid)}</td>
                          <td className={cx(table.td, 'tabular text-right font-medium text-slate-900')}>{money(s.ending_balance)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          ) : null}

          <p className="flex gap-2 text-[13px] leading-relaxed text-slate-500">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            This calculator is for illustration only and does not constitute a mortgage offer or pre-approval. Calculations assume a fixed
            rate compounded semi-annually for the full amortization period. Default insurance premiums are estimates and are added to the
            mortgage amount. Actual payments, rates and eligibility are determined at the time of application.
          </p>
        </div>
      </section>
    </>
  )
}
