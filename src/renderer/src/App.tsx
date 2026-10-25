import { useCallback, useEffect, useRef, useState } from 'react'
import type { GameManifest, GameStatus, UpdateInfo } from '@shared/types'
import { api, type Ctx, type Screen, type TaskState } from './state'
import { Library } from './screens/Library'
import { Install } from './screens/Install'
import { Settings } from './screens/Settings'
import { Update } from './screens/Update'
import { Stars } from './components/Stars'
import { ambience, setSoundsOn, sfx, soundsOn } from './sound'

const LOG_MAX = 4000

export function App(): React.JSX.Element {
  const [games, setGames] = useState<GameManifest[]>([])
  const [statuses, setStatuses] = useState<Record<string, GameStatus>>({})
  const [updates, setUpdates] = useState<Record<string, UpdateInfo | undefined>>({})
  const [tasks, setTasks] = useState<Record<string, TaskState | undefined>>({})
  const [selected, setSelected] = useState<string>('')
  const [screen, setScreen] = useState<Screen>('library')
  const [toastText, setToastText] = useState<string | null>(null)
  const toastTimer = useRef<number>(0)
  const [sounds, setSounds] = useState(soundsOn())

  // the ambience of space, from the start
  useEffect(() => ambience(soundsOn() && !document.hidden), [])

  // a pressed button's sound: its data-sound, else a confirmation
  useEffect(() => {
    const onClick = (e: MouseEvent): void => {
      const b = (e.target as HTMLElement | null)?.closest('button')
      if (b && !b.disabled) sfx((b.dataset.sound as Parameters<typeof sfx>[0]) || 'select')
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])

  const toast = useCallback((text: string) => {
    setToastText(text)
    sfx('error')
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToastText(null), 5000)
  }, [])

  const refresh = useCallback(async (id?: string) => {
    const list = id ? [id] : (await api.games()).map((g) => g.id)
    const res = await Promise.all(list.map((x) => api.status(x)))
    setStatuses((old) => ({ ...old, ...Object.fromEntries(res.map((r) => [r.id, r])) }))
    for (const r of res) {
      if (r.built || r.hasSources) {
        void api
          .checkUpdates(r.id)
          .then((u) => setUpdates((old) => ({ ...old, [r.id]: u })))
          .catch(() => undefined)
      }
    }
  }, [])

  useEffect(() => {
    void (async () => {
      const g = await api.games()
      setGames(g)
      const st = await Promise.all(g.map((x) => api.status(x.id)))
      setStatuses(Object.fromEntries(st.map((r) => [r.id, r])))
      const first = st.find((r) => r.built) ?? st.find((r) => g.find((m) => m.id === r.id)?.status === 'available')
      const [startScreen, startGame] = decodeURIComponent(location.hash.slice(1)).split(':')
      setSelected(g.find((x) => x.id === startGame)?.id ?? first?.id ?? g[0]?.id ?? '')
      if (['library', 'install', 'settings', 'update'].includes(startScreen)) setScreen(startScreen as Screen)
      void refresh()
    })()
  }, [refresh])

  useEffect(
    () =>
      api.onEvent((e) => {
        if (e.type === 'running') {
          void refresh(e.gameId)
          return
        }
        if (e.type === 'start') {
          setTasks((old) => ({ ...old, [e.gameId]: { kind: e.kind, step: null, percent: null, log: [] } }))
          return
        }
        if (e.type === 'done') void refresh(e.gameId)
        setTasks((old) => {
          const base = old[e.gameId]
          if (!base) return old
          const next: TaskState = { ...base }
          if (e.type === 'log') next.log = [...base.log, e.line].slice(-LOG_MAX)
          if (e.type === 'step') {
            next.step = { n: e.n, total: e.total, message: e.message }
            next.percent = null
            next.log = [...base.log, `[${e.n}/${e.total}] ${e.message}`].slice(-LOG_MAX)
          }
          if (e.type === 'percent') next.percent = e.value
          if (e.type === 'done') {
            next.done = { ok: e.ok, message: e.message }
            sfx(e.ok ? 'done' : 'error')
          }
          return { ...old, [e.gameId]: next }
        })
      }),
    [refresh]
  )

  // opening the install or update screen clears a finished job's report
  const go = useCallback(
    (s: Screen) => {
      setScreen(s)
      if (s === 'install' || s === 'update') {
        setTasks((old) => {
          const t = old[selected]
          if (t?.done) return { ...old, [selected]: undefined }
          return old
        })
      }
    },
    [selected]
  )

  const select = useCallback((id: string) => setSelected(id), [])

  if (!games.length || !selected) return <div className="app" />

  const ctx: Ctx = { games, statuses, updates, tasks, selected, select, go, refresh, toast }

  return (
    <div className="app">
      <Stars />
      <header className="topbar">
        <svg width="26" height="26" viewBox="0 0 30 30" aria-hidden="true">
          <path d="M15 2l4 9 9 4-9 4-4 9-4-9-9-4 9-4z" fill="#FF8A1F" />
        </svg>
        <span className="brand">RAC Native</span>
        <span className="brand-sub">Galactic map</span>
        <span className="right mono muted" style={{ fontSize: 13 }}>
          {statuses[selected]?.dir ?? ''}
        </span>
        <button
          className="sound-toggle"
          data-sound="tick"
          aria-label={sounds ? 'Turn the sounds off' : 'Turn the sounds on'}
          title={sounds ? 'Sounds on' : 'Sounds off'}
          onClick={() => setSounds(setSoundsOn(!soundsOn()))}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9z" />
            {sounds ? <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /> : <path d="M17 9l5 6M22 9l-5 6" />}
          </svg>
        </button>
      </header>
      {screen === 'library' && <Library ctx={ctx} />}
      {screen === 'install' && <Install ctx={ctx} />}
      {screen === 'settings' && <Settings ctx={ctx} />}
      {screen === 'update' && <Update ctx={ctx} />}
      {toastText && (
        <div className="msg" role="status" style={{ position: 'absolute', left: '50%', bottom: 64, transform: 'translateX(-50%)', zIndex: 10, background: '#0c1426', maxWidth: 720 }}>
          {toastText}
        </div>
      )}
    </div>
  )
}
