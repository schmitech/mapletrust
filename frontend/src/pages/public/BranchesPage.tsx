import { Clock, MapPin, Phone, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Select, Skeleton } from '../../components/ui'
import { api } from '../../lib/api'
import type { Branch } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { PageIntro } from './components/shared'

const PROVINCES: [string, string][] = [
  ['AB', 'Alberta'],
  ['BC', 'British Columbia'],
  ['MB', 'Manitoba'],
  ['NB', 'New Brunswick'],
  ['NL', 'Newfoundland and Labrador'],
  ['NS', 'Nova Scotia'],
  ['NT', 'Northwest Territories'],
  ['NU', 'Nunavut'],
  ['ON', 'Ontario'],
  ['PE', 'Prince Edward Island'],
  ['QC', 'Quebec'],
  ['SK', 'Saskatchewan'],
  ['YT', 'Yukon'],
]

function BranchCard({ branch }: { branch: Branch }) {
  return (
    <Card className="flex flex-col">
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="text-[17px] font-semibold text-navy-900">{branch.name}</h2>
          <p className="text-[13px] text-slate-500">{branch.city}, {branch.province}</p>
        </div>
        <span className="tabular text-[12.5px] text-slate-500">Transit {branch.transit_number}</span>
      </div>
      <div className="grid flex-1 gap-5 px-5 py-4 sm:grid-cols-2">
        <div className="space-y-3 text-sm">
          <p className="flex gap-2 text-slate-700">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <span>{branch.address}<br />{branch.city}, {branch.province} {branch.postal_code}</span>
          </p>
          <p className="flex gap-2">
            <Phone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <a href={`tel:${branch.phone.replace(/[^0-9+]/g, '')}`} className="tabular font-medium text-navy-800 hover:underline">{branch.phone}</a>
          </p>
          <div className="flex flex-wrap gap-1.5 pt-1" aria-label="Services">
            {branch.services.map((s) => <Badge key={s} tone="emerald">{s}</Badge>)}
          </div>
        </div>
        <div>
          <h3 className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-slate-700">
            <Clock className="h-4 w-4 text-slate-400" aria-hidden="true" /> Hours
          </h3>
          <table className="w-full text-[13px]">
            <tbody>
              {Object.entries(branch.hours).map(([day, range]) => (
                <tr key={day} className="border-b border-slate-100 last:border-0">
                  <th scope="row" className="py-1.5 pr-3 text-left font-normal text-slate-500">{day}</th>
                  <td className={range === 'Closed' ? 'py-1.5 text-right text-slate-400' : 'py-1.5 text-right text-slate-800'}>{range}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  )
}

export default function BranchesPage() {
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [province, setProvince] = useState('')

  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])

  const { data, error, loading, reload } = useApi(() => api.get<Branch[]>('/public/branches', { q, province }), [q, province])

  const clear = () => {
    setSearch('')
    setQ('')
    setProvince('')
  }

  return (
    <>
      <PageIntro eyebrow="Branches" title="Find a branch">
        Visit a MapleTrust branch for personal banking, mortgage advice and financial planning. Search by branch name, city, street or postal code.
      </PageIntro>

      <section className="mx-auto max-w-7xl px-6 py-10">
        <form className="grid gap-4 sm:grid-cols-[1fr_260px_auto] sm:items-end" role="search" onSubmit={(e) => { e.preventDefault(); setQ(search.trim()) }}>
          <Field label="Search branches" htmlFor="branch-q">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input id="branch-q" type="search" maxLength={60} placeholder="City, street, branch name or postal code" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
            </div>
          </Field>
          <Field label="Province or territory" htmlFor="branch-prov">
            <Select id="branch-prov" value={province} onChange={(e) => setProvince(e.target.value)}>
              <option value="">All provinces and territories</option>
              {PROVINCES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </Select>
          </Field>
          <Button variant="secondary" onClick={clear} disabled={!search && !province}>Clear filters</Button>
        </form>

        <div className="mt-8" aria-live="polite" aria-busy={loading}>
          {loading && !data ? (
            <div className="grid gap-6 lg:grid-cols-2" role="status" aria-label="Loading branches">
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-60" />)}
            </div>
          ) : error ? (
            <Card><ErrorState message={error} onRetry={reload} /></Card>
          ) : !data || data.length === 0 ? (
            <Card>
              <EmptyState
                icon={<MapPin className="h-5 w-5" />}
                title="No branches match your search"
                description="Try a different city or postal code, or choose another province."
                action={<Button variant="secondary" size="sm" onClick={clear}>Clear filters</Button>}
              />
            </Card>
          ) : (
            <>
              <p className="mb-4 text-sm text-slate-600">
                {data.length} {data.length === 1 ? 'branch' : 'branches'} found{loading ? ' — updating…' : ''}
              </p>
              <div className="grid gap-6 lg:grid-cols-2">
                {data.map((b) => <BranchCard key={b.transit_number} branch={b} />)}
              </div>
            </>
          )}
        </div>
      </section>
    </>
  )
}
