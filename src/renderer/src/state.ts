import type { GameManifest, GameStatus, PlanetLook, UpdateInfo } from '@shared/types'

export interface TaskState {
  kind: 'install' | 'update'
  step: { n: number; total: number; message: string } | null
  percent: number | null
  log: string[]
  done?: { ok: boolean; message: string }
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
  toast: (text: string) => void
}

export type Screen = 'library' | 'install' | 'settings' | 'update'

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

/** The game's state in a few words, and the colour of its dot. */
export function stateOf(g: GameManifest, s?: GameStatus, u?: UpdateInfo, t?: TaskState): { text: string; tone: string } {
  if (g.status === 'planned') return { text: 'Coming to your galaxy soon', tone: 'var(--faint)' }
  if (t && !t.done) return { text: t.kind === 'install' ? 'Installing' : 'Updating', tone: 'var(--accent)' }
  if (s?.running) return { text: 'Running', tone: 'var(--cyan)' }
  if (!s?.built) return { text: s?.hasSources ? 'Not built yet' : 'Not installed', tone: 'var(--muted)' }
  if (u?.available) return { text: 'Update ready', tone: 'var(--warn)' }
  return { text: 'Ready', tone: 'var(--ok)' }
}
