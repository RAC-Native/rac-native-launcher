import { useCallback, useEffect, useRef, useState } from 'react'
import type { CrashInfo, DiscInfo, GameManifest, GameStatus, LauncherUpdate, UpdateInfo } from '@shared/types'
import { api, type Ctx, type Screen, type TaskState } from './state'
import { Library } from './screens/Library'
import { Install } from './screens/Install'
import { Settings } from './screens/Settings'
import { Update } from './screens/Update'
import { Prefs } from './screens/Prefs'
import { Stars } from './components/Stars'
import { QuickMenu } from './components/QuickMenu'
import { CrashDialog } from './components/CrashDialog'
import { ask, Questions } from './components/Modal'
import { Icon } from './components/Footer'
import { ambience, applySound, gameRunning, sfx } from './sound'

/** the games running now: the ambience is silent while there is one */
const playing = new Set<string>()
import { onPadConnected, setGlobalPad } from './nav'
import { familyOf, rumble, stopRumble } from './input'
import { getPrefs, setPref, usePrefs, useT, t as tNow } from './prefs'

const LOG_MAX = 4000
const SCREENS: Screen[] = ['library', 'install', 'settings', 'update', 'prefs']

export function App(): React.JSX.Element {
  const p = usePrefs()
  const t = useT()
  const [games, setGames] = useState<GameManifest[]>([])
  const [statuses, setStatuses] = useState<Record<string, GameStatus>>({})
  const [updates, setUpdates] = useState<Record<string, UpdateInfo | undefined>>({})
  const [tasks, setTasks] = useState<Record<string, TaskState | undefined>>({})
  const [selected, setSelected] = useState<string>('')
  const [screen, setScreen] = useState<Screen>('library')
  const [toastMsg, setToastMsg] = useState<{ text: string; kind: 'error' | 'info' } | null>(null)
  const toastTimer = useRef<number>(0)
  const [menu, setMenu] = useState(false)
  const [crash, setCrash] = useState<{ gameId: string; info: CrashInfo } | null>(null)
  const [launcherUpd, setLauncherUpd] = useState<LauncherUpdate | null>(null)
  const [dropped, setDropped] = useState<DiscInfo | null>(null)
  const [dragging, setDragging] = useState(false)

  // the sounds follow the preferences (on / off, the volumes)
  useEffect(() => applySound(p), [p.sounds, p.sfxVolume, p.ambienceVolume]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => ambience(getPrefs().sounds && !document.hidden), [])

  // a pressed button's sound: its data-sound, else a confirmation
  useEffect(() => {
    const onClick = (e: MouseEvent): void => {
      const b = (e.target as HTMLElement | null)?.closest('button')
      if (b && !b.disabled) sfx((b.dataset.sound as Parameters<typeof sfx>[0]) || 'select')
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])

  const toast = useCallback((text: string, kind: 'error' | 'info' = 'error') => {
    setToastMsg({ text, kind })
    if (kind === 'error') {
      sfx('error')
      rumble('error')
    } else sfx('tick')
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToastMsg(null), kind === 'error' ? 6000 : 3500)
  }, [])

  // the motors stop when the window loses the focus (a game starts) and before the launcher closes: the main process
  // calls this first, since an effect cut short by the process ending would go on for good
  useEffect(() => {
    ;(window as unknown as { __stopRumble: () => Promise<void> }).__stopRumble = stopRumble
    const off = (): void => void stopRumble()
    window.addEventListener('blur', off)
    return () => window.removeEventListener('blur', off)
  }, [])

  // the buttons no screen takes: the quick menu, full screen, quit
  useEffect(() => {
    setGlobalPad((a) => {
      if (a === 'start') setMenu((m) => !m)
      else if (a === 'select' || a === 'fullscreen') void api.toggleFullscreen()
      else if (a === 'quit') void api.quit()
    })
  }, [])

  // a controller plugged in: its kind, once
  useEffect(
    () =>
      onPadConnected((gp) => {
        const fam = familyOf(gp.id)
        toast(tNow('pad.connected', { kind: tNow(`pad.${fam}`) }), 'info')
      }),
    [toast]
  )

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
      if (SCREENS.includes(startScreen as Screen)) setScreen(startScreen as Screen)
      void refresh()
    })()
  }, [refresh])

  // the launcher's own updates: checked at start (when wanted), shown in the top bar
  useEffect(() => {
    const off = api.onLauncherUpdate(setLauncherUpd)
    if (getPrefs().checkLauncherUpdates) void api.checkLauncherUpdate().then(setLauncherUpd).catch(() => undefined)
    return off
  }, [])

  useEffect(
    () =>
      api.onEvent((e) => {
        if (e.type === 'container') {
          void ask(e.title, e.text, [tNow('act.continue'), tNow('common.cancel')]).then((i) => api.answerContainer(e.gameId, i === 0))
          return
        }
        if (e.type === 'running') {
          if (e.running) playing.add(e.gameId)
          else playing.delete(e.gameId)
          gameRunning(playing.size > 0)
          void refresh(e.gameId)
          if (!e.running && e.crash) {
            setCrash({ gameId: e.gameId, info: e.crash })
            sfx('error')
          }
          return
        }
        if (e.type === 'start') {
          setTasks((old) => ({ ...old, [e.gameId]: { kind: e.kind, step: null, percent: null, log: [], started: Date.now(), stepStarted: Date.now() } }))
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
            next.stepStarted = Date.now()
            next.percentStarted = undefined
            next.log = [...base.log, `[${e.n}/${e.total}] ${e.message}`].slice(-LOG_MAX)
          }
          if (e.type === 'percent') {
            next.percent = e.value
            if (next.percentStarted === undefined) next.percentStarted = { at: Date.now(), value: e.value }
          }
          if (e.type === 'done') {
            next.done = { ok: e.ok, message: e.message }
            next.finished = Date.now()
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
      setMenu(false)
      if (s === 'install' || s === 'update') {
        setTasks((old) => {
          const tk = old[selected]
          if (tk?.done) return { ...old, [selected]: undefined }
          return old
        })
      }
    },
    [selected]
  )

  const select = useCallback((id: string) => setSelected(id), [])

  // a disc image dropped anywhere: which game it is, then its install screen
  useEffect(() => {
    let depth = 0
    const over = (e: DragEvent): void => {
      if (!e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
    const enter = (e: DragEvent): void => {
      if (!e.dataTransfer?.types.includes('Files')) return
      depth++
      setDragging(true)
    }
    const leave = (): void => {
      depth = Math.max(0, depth - 1)
      if (!depth) setDragging(false)
    }
    const drop = async (e: DragEvent): Promise<void> => {
      e.preventDefault()
      depth = 0
      setDragging(false)
      const f = e.dataTransfer?.files[0]
      if (!f) return
      const path = api.pathOf(f)
      if (!path) return
      const d = await api.checkDisc(path)
      if (!d.supported || !d.gameId) {
        toast(d.message)
        return
      }
      setDropped(d)
      setSelected(d.gameId)
      setScreen('install')
      toast(tNow('drop.found', { game: d.message }), 'info')
    }
    const onDrop = (e: DragEvent): void => void drop(e)
    window.addEventListener('dragover', over)
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', onDrop)
    }
  }, [toast])

  if (!games.length || !selected) return <div className="app" />

  const ctx: Ctx = { games, statuses, updates, tasks, selected, select, go, refresh, toast, dropped, clearDropped: () => setDropped(null) }

  return (
    <div className="app">
      <Stars />
      <header className="topbar">
        <svg width="26" height="26" viewBox="0 0 30 30" aria-hidden="true">
          <path d="M15 2l4 9 9 4-9 4-4 9-4-9-9-4 9-4z" fill="#FF8A1F" />
        </svg>
        <span className="brand">RAC Native</span>
        <span className="brand-sub">{t('app.sub')}</span>
        <span className="right" />
        {launcherUpd?.available && (
          <button className="upd-pill" data-nav onClick={() => go('prefs')} title={t('lu.available', { v: launcherUpd.latest ?? '' })}>
            {t('lu.pill', { v: launcherUpd.latest ?? '' })}
          </button>
        )}
        <button
          className="sound-toggle"
          data-nav
          data-sound="tick"
          aria-label={p.sounds ? t('app.soundsOff') : t('app.soundsOn')}
          title={p.sounds ? t('app.soundsAreOn') : t('app.soundsAreOff')}
          onClick={() => void setPref('sounds', !p.sounds)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9z" />
            {p.sounds ? <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /> : <path d="M17 9l5 6M22 9l-5 6" />}
          </svg>
        </button>
        <button className="sound-toggle" data-nav aria-label={t('app.fullscreen')} title={t('app.fullscreen')} onClick={() => void api.toggleFullscreen()}>
          <Icon name="expand" size={18} />
        </button>
        <button className="sound-toggle" data-nav aria-label={t('prefs.title')} title={t('prefs.title')} onClick={() => go(screen === 'prefs' ? 'library' : 'prefs')}>
          <Icon name="gear" size={18} />
        </button>
        <button className="sound-toggle close" data-nav aria-label={t('menu.quit')} title={t('menu.quit')} onClick={() => void api.quit()}>
          <Icon name="power" size={18} />
        </button>
      </header>
      {screen === 'library' && <Library ctx={ctx} />}
      {screen === 'install' && <Install ctx={ctx} />}
      {screen === 'settings' && <Settings ctx={ctx} />}
      {screen === 'update' && <Update ctx={ctx} />}
      {screen === 'prefs' && <Prefs ctx={ctx} update={launcherUpd} setUpdate={setLauncherUpd} />}
      {menu && <QuickMenu ctx={ctx} screen={screen} close={() => setMenu(false)} />}
      {crash && <CrashDialog ctx={ctx} gameId={crash.gameId} info={crash.info} close={() => setCrash(null)} />}
      <Questions />
      {dragging && (
        <div className="drop-zone" aria-hidden="true">
          <span>{t('drop.here')}</span>
        </div>
      )}
      {toastMsg && (
        <div className={'toast ' + toastMsg.kind} role="status">
          {toastMsg.text}
        </div>
      )}
    </div>
  )
}
