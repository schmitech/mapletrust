import { Compass } from 'lucide-react'
import { Link } from 'react-router'

export default function NotFoundPage({ inApp = false }: { inApp?: boolean }) {
  return (
    <div className={`flex flex-col items-center justify-center px-6 text-center ${inApp ? 'py-24' : 'py-32'}`}>
      <div className="mb-4 rounded-full bg-navy-50 p-4 text-navy-700"><Compass className="h-7 w-7" /></div>
      <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Page not found</p>
      <h1 className="mt-2 text-2xl font-semibold text-slate-900">We couldn't find that page</h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">The page may have moved, or the address may be mistyped.</p>
      <Link to={inApp ? '..' : '/'} relative="path" className="mt-6 inline-flex h-10 items-center rounded-lg bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-800">
        {inApp ? 'Back' : 'Return home'}
      </Link>
    </div>
  )
}
