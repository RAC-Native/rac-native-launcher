import type { DiscInfo, GameManifest, GameStatus, PlanetLook, UpdateInfo } from '@shared/types'
import type { T } from './prefs'

export interface TaskState {
  kind: 'install' | 'update'
  step: { n: number; total: number; message: string } | null
  percent: number | null
  log: string[]
  done?: { ok: boolean; message: string }
  /** when the job, its current step and its first percentage started (for the time left), and when it ended */
  started: number
  stepStarted: number
  percentStarted?: { at: number; value: number }
  finished?: number
}

export interface Ctx {
  games: GameManifest[]
  statuses: Record<string, GameStatus>
  updates: Record<string, UpdateInfo | undefined>
  tasks: Record<string, TaskState | undefined>
  selected: string
  select: (id: string) => void
  go: (screen: Screen) => void
  refresh: (id?: string) => Promise<void>
  toast: (text: string, kind?: 'error' | 'info') => void
  /** a disc image dropped on the window, for the install screen */
  dropped: DiscInfo | null
  clearDropped: () => void
}

export type Screen = 'library' | 'install' | 'settings' | 'update' | 'prefs'

export const api = window.launcher

export function planetFor(g: GameManifest, s?: GameStatus): PlanetLook {
  const want = s?.progress?.planet?.toLowerCase()
  return g.planets.find((p) => p.id === want) ?? g.planets.find((p) => p.id === g.coverPlanet) ?? g.planets[0]
}

/** The planets the save reached, in the game's order (progress.json "visited", plus the current one). */
export function reachedPlanets(g: GameManifest, s?: GameStatus): PlanetLook[] {
  const p = s?.progress
  if (!p) return []
  const ids = new Set([...(p.visited ?? []), ...(p.planet ? [p.planet] : [])].map((x) => x.toLowerCase()))
  return g.planets.filter((pl) => ids.has(pl.id))
}

export function playtime(sec?: number): string {
  if (!sec) return ''
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  return h ? `${h}h ${m}m` : `${m}m`
}

/** A duration in minutes and seconds ("4 min", "40 s"). */
export function duration(t: T, ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return t('time.s', { n: s })
  const m = Math.round(s / 60)
  if (m < 60) return t('time.min', { n: m })
  return t('time.h', { h: Math.floor(m / 60), m: m % 60 })
}

/** The time left in the current step, from how fast its percentage has moved; null when it cannot be told yet. */
export function timeLeft(task: TaskState, now: number): number | null {
  const p0 = task.percentStarted
  if (task.percent == null || !p0 || task.percent <= p0.value) return null
  const rate = (task.percent - p0.value) / (now - p0.at)
  if (rate <= 0 || now - p0.at < 3000) return null
  return (100 - task.percent) / rate
}

/** The game's state in a few words, and the colour of its dot. */
export function stateOf(t: T, g: GameManifest, s?: GameStatus, u?: UpdateInfo, tk?: TaskState): { text: string; tone: string } {
  if (g.status === 'planned') return { text: t(g.unsupported ? 'st.unsupported' : 'st.planned'), tone: 'var(--faint)' }
  if (tk && !tk.done) return { text: tk.kind === 'install' ? t('st.installing') : t('st.updating'), tone: 'var(--accent)' }
  if (s?.running) return { text: t('st.running'), tone: 'var(--cyan)' }
  if (!s?.built) return { text: s?.hasSources ? t('st.notBuilt') : t('st.notInstalled'), tone: 'var(--muted)' }
  if (u?.available) return { text: t('st.updateReady'), tone: 'var(--warn)' }
  return { text: t('st.ready'), tone: 'var(--ok)' }
}
