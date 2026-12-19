import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { Charts } from './components/Charts'
import { EventsFeed } from './components/EventsFeed'
import { Header } from './components/Header'
import { KpiGrid } from './components/KpiGrid'
import { Login } from './components/Login'
import { RequestTable } from './components/RequestTable'
import { useTelemetry } from './useTelemetry'

type Auth = 'checking' | 'login' | 'authed'

export default function App() {
  const [auth, setAuth] = useState<Auth>('checking')
  const [notice, setNotice] = useState<string>()

  useEffect(() => {
    api.session().then(
      () => setAuth('authed'),
      () => setAuth('login'),
    )
  }, [])

  const expired = useCallback(() => {
    setNotice('Your presenter session has ended. Please sign in again.')
    setAuth('login')
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } finally {
      setNotice(undefined)
      setAuth('login')
    }
  }, [])

  if (auth === 'checking') return null
  if (auth === 'login')
    return (
      <Login
        notice={notice}
        onSuccess={() => {
          setNotice(undefined)
          setAuth('authed')
        }}
      />
    )
  return <Dashboard onUnauthorized={expired} onLogout={logout} />
}

function Dashboard({ onUnauthorized, onLogout }: { onUnauthorized: () => void; onLogout: () => void }) {
  const { metrics, series, requests, events, connection } = useTelemetry(onUnauthorized)
  const [pausedAt, setPausedAt] = useState<number | null>(null)
  const [clearedReq, setClearedReq] = useState(0)
  const [clearedEvt, setClearedEvt] = useState(0)

  const latestReq = requests.at(-1)?.seq ?? 0

  return (
    <div className="flex min-h-full flex-col xl:h-full xl:overflow-hidden">
      <Header connection={connection} paused={pausedAt !== null} uptime={metrics?.uptime_seconds ?? null} onLogout={onLogout} />
      <main className="flex flex-1 flex-col gap-2.5 p-2.5 xl:min-h-0">
        <KpiGrid metrics={metrics} />
        <Charts metrics={metrics} series={series} />
        <div className="flex flex-col gap-2.5 max-xl:[&>section]:h-[640px] xl:min-h-0 xl:flex-1 xl:flex-row">
          <RequestTable
            requests={requests}
            pausedAt={pausedAt}
            onTogglePause={() => setPausedAt((p) => (p === null ? latestReq : null))}
            clearedAt={clearedReq}
            onClear={() => {
              setClearedReq(latestReq)
              if (pausedAt !== null) setPausedAt(latestReq)
            }}
          />
          <EventsFeed events={events} clearedAt={clearedEvt} onClear={() => setClearedEvt(events.at(-1)?.seq ?? 0)} />
        </div>
      </main>
    </div>
  )
}
