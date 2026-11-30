// Which input the player uses now (the keyboard and mouse, a touch screen, or a controller, and which kind), for the
// button pictures: the last one touched wins. A touch screen shows no button pictures and no focus ring (the page's
// <html data-input="touch">). A controller's kind is told from its USB vendor (in the Gamepad API's id).
import { useSyncExternalStore } from 'react'
import { getEnv, getPrefs, usePrefs } from './prefs'

export type Family = 'xbox' | 'playstation' | 'nintendo' | 'deck'
export interface InputState {
  mode: 'keyboard' | 'pad' | 'touch'
  family: Family
  /** the controller used last (its index), for the rumble */
  pad: number | null
}

let state: InputState = { mode: 'keyboard', family: 'xbox', pad: null }
const subs = new Set<() => void>()

function set(p: Partial<InputState>): void {
  const next = { ...state, ...p }
  if (next.mode === state.mode && next.family === state.family && next.pad === state.pad) return
  state = next
  document.documentElement.dataset.input = next.mode
  subs.forEach((f) => f())
}

/** A controller's kind from its id ("Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)"). */
export function familyOf(id: string): Family {
  const s = id.toLowerCase()
  const vendor = /vendor:\s*([0-9a-f]{4})/.exec(s)?.[1] ?? /^([0-9a-f]{4})-/.exec(s)?.[1]
  const product = /product:\s*([0-9a-f]{4})/.exec(s)?.[1] ?? /^[0-9a-f]{4}-([0-9a-f]{4})/.exec(s)?.[1]
  if (vendor === '054c') return 'playstation'
  if (vendor === '057e') return 'nintendo'
  if (vendor === '28de') {
    // Valve: the Deck's own controls (1205), else Steam Input's virtual pad, which shows the Deck's pictures on a Deck
    if (product === '1205' || getEnv().steamDeck) return 'deck'
    return 'xbox'
  }
  if (vendor) return 'xbox'
  // (no vendor in the id: its name)
  if (/xbox|xinput/.test(s)) return 'xbox'
  if (/dualsense|dualshock|playstation|^wireless controller/.test(s)) return 'playstation'
  if (/pro controller|joy-con|nintendo|switch/.test(s)) return 'nintendo'
  if (getEnv().steamDeck) return 'deck'
  return 'xbox'
}

export function noteKeyboard(): void {
  set({ mode: 'keyboard' })
}

export function noteTouch(): void {
  set({ mode: 'touch' })
}

export function notePad(gp: Gamepad): void {
  set({ mode: 'pad', family: familyOf(gp.id), pad: gp.index })
}

export function inputState(): InputState {
  return state
}

function subscribe(f: () => void): () => void {
  subs.add(f)
  return () => subs.delete(f)
}

/** The pictures to show: the keyboard's keys, or a controller family's buttons (the chosen family when not "auto"). */
export function useInput(): { mode: InputState['mode']; family: Family; swap: boolean } {
  const s = useSyncExternalStore(subscribe, inputState)
  const p = usePrefs()
  const family = p.glyphs === 'auto' ? s.family : p.glyphs
  return { mode: s.mode, family, swap: family === 'nintendo' && p.nintendoConfirmRight }
}

/** Nintendo's layout: confirm with the right button (A), back with the bottom one (B). */
export function confirmSwapped(): boolean {
  const p = getPrefs()
  const family = p.glyphs === 'auto' ? state.family : p.glyphs
  return family === 'nintendo' && p.nintendoConfirmRight
}

/** A short rumble on the controller used last (if it can, and the preference is on). */
export function rumble(kind: 'tap' | 'launch' | 'error'): void {
  if (state.pad === null || !getPrefs().vibration) return
  const gp = navigator.getGamepads()[state.pad]
  const act = gp?.vibrationActuator
  if (!act) return
  const fx = kind === 'tap' ? { duration: 40, strongMagnitude: 0, weakMagnitude: 0.35 } : kind === 'launch' ? { duration: 320, strongMagnitude: 0.7, weakMagnitude: 0.5 } : { duration: 160, strongMagnitude: 0.5, weakMagnitude: 0 }
  void act.playEffect('dual-rumble', { startDelay: 0, ...fx }).catch(() => undefined)
}

/** Stops every controller's motors: an effect cut short by the launcher closing would otherwise go on for good. */
export async function stopRumble(): Promise<void> {
  const resets = navigator
    .getGamepads()
    .filter((gp): gp is Gamepad => !!gp?.vibrationActuator)
    .map((gp) => Promise.resolve(gp.vibrationActuator!.reset()).catch(() => undefined))
  await Promise.race([Promise.all(resets), new Promise((r) => setTimeout(r, 150))])
}
