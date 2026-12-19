import { Package } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { Card, EmptyState, ErrorState, Skeleton, Tabs } from '../../components/ui'
import { api } from '../../lib/api'
import type { Product } from '../../lib/types'
import { useApi } from '../../lib/useApi'
import { CATEGORIES, PageIntro, ProductCard, type Category } from './components/shared'

type Filter = Category | 'all'

export default function ProductsPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('category')
  const category: Filter = CATEGORIES.some((c) => c.value === raw) ? (raw as Category) : 'all'

  const { data, error, loading, reload } = useApi(
    () => api.get<Product[]>('/public/products', { category: category === 'all' ? undefined : category }),
    [category],
  )

  const setCategory = (c: Filter) => setParams(c === 'all' ? {} : { category: c }, { replace: true })

  return (
    <>
      <PageIntro eyebrow="Products & rates" title="Accounts, cards and borrowing">
        Compare MapleTrust products, current rates and monthly fees. All amounts are in Canadian dollars.
      </PageIntro>

      <section className="mx-auto max-w-7xl px-6 py-10">
        <Tabs<Filter>
          items={[{ value: 'all', label: 'All products' }, ...CATEGORIES.map((c) => ({ value: c.value, label: c.label }))]}
          value={category}
          onChange={setCategory}
        />

        <div className="mt-8" aria-live="polite" aria-busy={loading}>
          {loading ? (
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading products">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-96" />)}
            </div>
          ) : error ? (
            <Card><ErrorState message={error} onRetry={reload} /></Card>
          ) : !data || data.length === 0 ? (
            <Card>
              <EmptyState icon={<Package className="h-5 w-5" />} title="No products in this category" description="Try another category to see more products." />
            </Card>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {data.map((p) => <ProductCard key={p.slug} product={p} />)}
            </div>
          )}
        </div>

        <p className="mt-10 text-[13px] leading-relaxed text-slate-500">
          Rates and fees are illustrative and subject to change. Credit products are subject to approval. Mortgage rates shown are posted
          rates; your rate may differ based on term, amortization and insurance requirements.
        </p>
      </section>
    </>
  )
}
