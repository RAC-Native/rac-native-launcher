// The launcher's preferences and environment, read once from the main process and kept here for every screen.
import { useSyncExternalStore } from 'react'
import type { EnvInfo, GameManifest, Prefs } from '@shared/types'
import { translate, type Key } from '@shared/i18n'

let prefs: Prefs | null = null
let env: EnvInfo | null = null
const subs = new Set<() => void>()

const notify = (): void => subs.forEach((f) => f())

export async function loadPrefs(): Promise<void> {
  ;[prefs, env] = await Promise.all([window.launcher.prefs(), window.launcher.env()])
  document.documentElement.lang = prefs.lang
  notify()
}

// (once: the main process changes some on its own)
window.launcher.onPrefs((p) => {
  prefs = p
  notify()
})

export function getPrefs(): Prefs {
  if (!prefs) throw new Error('prefs not loaded')
  return prefs
}

export function getEnv(): EnvInfo {
  if (!env) throw new Error('env not loaded')
  return env
}

export async function setPref<K extends keyof Prefs>(k: K, v: Prefs[K]): Promise<void> {
  if (!prefs) return
  prefs = { ...prefs, [k]: v }
  if (k === 'lang') document.documentElement.lang = String(v)
  notify()
  prefs = await window.launcher.setPrefs({ [k]: v })
  notify()
}

function subscribe(f: () => void): () => void {
  subs.add(f)
  return () => subs.delete(f)
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribe, getPrefs)
}

export type T = (key: Key, vars?: Record<string, string | number>) => string

/** The interface's texts in the chosen language. */
export function useT(): T {
  const lang = usePrefs().lang
  return (key, vars) => translate(lang, key, vars)
}

/** A text outside React (a toast from a callback). */
export function t(key: Key, vars?: Record<string, string | number>): string {
  return translate(prefs?.lang ?? 'en', key, vars)
}

/** A manifest's own text (a setting's name, a chip) in the chosen language, from its l10n table. */
export function gt(g: GameManifest, text: string): string {
  const lang = prefs?.lang ?? 'en'
  return g.l10n?.[lang]?.[text] ?? text
}
