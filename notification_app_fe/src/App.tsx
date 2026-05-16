import { useCallback, useEffect, useMemo, useState } from 'react'

type NotificationType = 'Placement' | 'Result' | 'Event'

type NotificationItem = {
  ID: string
  Type: NotificationType
  Message: string
  Timestamp: string
}

type ApiState =
  | { status: 'idle' | 'loading'; data: NotificationItem[]; error: '' }
  | { status: 'ready'; data: NotificationItem[]; error: '' }
  | { status: 'error'; data: NotificationItem[]; error: string }

const typeMeta: Record<NotificationType, { label: string; className: string; score: number }> = {
  Placement: { label: 'Placement', className: 'placement', score: 3 },
  Result: { label: 'Result', className: 'result', score: 2 },
  Event: { label: 'Event', className: 'event', score: 1 },
}

function formatTime(timestamp: string) {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestamp.replace(' ', 'T')))
}

function App() {
  const [limit, setLimit] = useState(10)
  const [state, setState] = useState<ApiState>({ status: 'idle', data: [], error: '' })

  const fetchPriorityNotifications = useCallback(async () => {
    setState((current) => ({ status: 'loading', data: current.data, error: '' }))
    try {
      if (window.location.hostname.endsWith('github.io')) {
        throw new Error('Live priority data requires the local backend. Run npm.cmd run dev:backend and open http://127.0.0.1:5173 for the API demo.')
      }

      const response = await fetch(`/api/priority-notifications?limit=${limit}`)
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Unable to load priority notifications')
      setState({ status: 'ready', data: body.notifications, error: '' })
      void fetch('/api/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          level: 'info',
          package: 'api',
          message: `Priority inbox loaded with ${body.notifications.length} notifications`,
        }),
      })
    } catch (error) {
      setState({
        status: 'error',
        data: [],
        error: error instanceof Error ? error.message : 'Unable to load priority notifications',
      })
    }
  }, [limit])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchPriorityNotifications()
    }, 0)

    return () => window.clearTimeout(timer)
  }, [fetchPriorityNotifications])

  const counts = useMemo(() => {
    return state.data.reduce(
      (summary, item) => {
        summary[item.Type] += 1
        return summary
      },
      { Placement: 0, Result: 0, Event: 0 } as Record<NotificationType, number>,
    )
  }, [state.data])

  return (
    <main className="app-shell">
      <section className="hero-panel">
        <div>
          <p className="eyebrow">Campus Notifications</p>
          <h1>Priority Inbox</h1>
          <p className="hero-copy">
            The inbox ranks unread campus updates by business importance first, then by recency,
            so placement alerts stay visible during high-traffic periods.
          </p>
        </div>

        <div className="controls" aria-label="Inbox controls">
          <label>
            Top notifications
            <select value={limit} onChange={(event) => setLimit(Number(event.target.value))}>
              <option value={10}>10</option>
              <option value={15}>15</option>
              <option value={20}>20</option>
            </select>
          </label>
          <button type="button" onClick={fetchPriorityNotifications} disabled={state.status === 'loading'}>
            {state.status === 'loading' ? 'Refreshing' : 'Refresh'}
          </button>
        </div>
      </section>

      <section className="summary-grid" aria-label="Notification type summary">
        {(Object.keys(typeMeta) as NotificationType[]).map((type) => (
          <article key={type}>
            <span className={`dot ${typeMeta[type].className}`} />
            <strong>{counts[type]}</strong>
            <p>{type} alerts</p>
          </article>
        ))}
      </section>

      <section className="inbox-panel" aria-live="polite">
        <div className="panel-title">
          <div>
            <p className="eyebrow">Ranked Output</p>
            <h2>Top {limit} unread notifications</h2>
          </div>
          <span>{state.status === 'ready' ? `${state.data.length} loaded` : state.status}</span>
        </div>

        {state.status === 'error' ? (
          <div className="error-box">
            <strong>Backend response</strong>
            <p>{state.error}</p>
          </div>
        ) : null}

        <div className="notification-list">
          {state.data.map((item, index) => (
            <article className="notification-row" key={item.ID}>
              <div className="rank">{String(index + 1).padStart(2, '0')}</div>
              <div>
                <span className={`pill ${typeMeta[item.Type].className}`}>{typeMeta[item.Type].label}</span>
                <h3>{item.Message}</h3>
                <p>{formatTime(item.Timestamp)}</p>
              </div>
              <div className="score">
                <span>Weight</span>
                <strong>{typeMeta[item.Type].score}</strong>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  )
}

export default App
