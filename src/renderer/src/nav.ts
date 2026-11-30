// Controller and keyboard navigation: the D-pad / left stick / arrow keys move the focus between [data-nav] elements
// by where they are on screen; A / Enter presses the focused one; the other buttons are actions for the screen.
//
// One loop reads the keyboard and the controllers for the whole app. The screens and the dialogs over them register
// a handler (usePad); the newest gets the actions first, and what it does not take (it returns true when it does) goes to the app's
// global handler (Start: the quick menu, Select / F11: full screen, holding B: quit). While a dialog (.modal) is open,
// the focus moves inside it only.
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { sfx } from './sound'
import { confirmSwapped, notePad, noteKeyboard, noteTouch, rumble } from './input'

export type PadAction = 'back' | 'y' | 'x' | 'l1' | 'r1' | 'start' | 'select' | 'left' | 'right' | 'fullscreen' | 'quit'
type Dir = 'up' | 'down' | 'left' | 'right'
/** true: the action was taken (a dialog takes them all); anything else: the global handler gets it too */
type Handler = (a: PadAction) => boolean | void

interface Entry {
  fn: { current: Handler }
  /** holding B on this screen quits the launcher */
  holdQuits: boolean
}
const stack: Entry[] = []
let global: Handler = () => false

function scope(): ParentNode {
  const m = document.querySelectorAll('.modal')
  return m.length ? m[m.length - 1] : document
}

function navigable(): HTMLElement[] {
  return Array.from(scope().querySelectorAll<HTMLElement>('[data-nav]')).filter((el) => {
    if ((el as HTMLButtonElement).disabled) return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  })
}

/** Focuses the screen's (or the open dialog's) [data-autofocus] element, else its first navigable one. */
export function focusFirst(): void {
  const els = navigable()
  const el = els.find((e) => e.hasAttribute('data-autofocus')) ?? els[0]
  el?.focus()
}

export function moveFocus(dir: Dir): boolean {
  const els = navigable()
  const cur = document.activeElement as HTMLElement | null
  if (!cur || !els.includes(cur)) {
    focusFirst()
    return true
  }
  const a = cur.getBoundingClientRect()
  const ax = a.left + a.width / 2
  const ay = a.top + a.height / 2
  let best: HTMLElement | null = null
  let bestScore = Infinity
  for (const el of els) {
    if (el === cur) continue
    const b = el.getBoundingClientRect()
    const bx = b.left + b.width / 2
    const by = b.top + b.height / 2
    const dx = bx - ax
    const dy = by - ay
    const main = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy
    const side = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx)
    if (main <= 4) continue
    const score = main + side * 2
    if (score < bestScore) {
      bestScore = score
      best = el
    }
  }
  if (!best) return false
  sfx('move')
  best.focus()
  best.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  return true
}

// --- the hold-B-to-quit indicator (0..1) ---
let hold = 0
const holdSubs = new Set<() => void>()
function setHold(v: number): void {
  if (v === hold) return
  hold = v
  holdSubs.forEach((f) => f())
}
export function useHold(): number {
  return useSyncExternalStore(
    (f) => {
      holdSubs.add(f)
      return () => holdSubs.delete(f)
    },
    () => hold
  )
}
const HOLD_MS = 1200

// --- controllers connected ---
const connectSubs = new Set<(gp: Gamepad) => void>()
export function onPadConnected(f: (gp: Gamepad) => void): () => void {
  connectSubs.add(f)
  return () => connectSubs.delete(f)
}

function dispatch(a: PadAction): void {
  if (a === 'back') sfx('back')
  else if (a === 'l1' || a === 'r1') sfx('course')
  else if (a === 'left' || a === 'right') sfx('tick')
  // (only the newest handler, then the global one: a screen under a dialog never gets the dialog's buttons)
  const top = stack[stack.length - 1]
  if (top && top.fn.current(a) === true) return
  global(a)
}

const lr = (): boolean => !!(document.activeElement as HTMLElement | null)?.hasAttribute('data-nav-lr')
function dir(d: Dir): void {
  if ((d === 'left' || d === 'right') && lr()) dispatch(d)
  else moveFocus(d)
}

function confirm(): void {
  rumble('tap')
  ;(document.activeElement as HTMLElement | null)?.click()
}

let started = false
function start(): void {
  if (started) return
  started = true

  const onKey = (e: KeyboardEvent): void => {
    noteKeyboard()
    const tag = (e.target as HTMLElement | null)?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      if (e.key === 'Escape') {
        e.preventDefault()
        dispatch('back')
      }
      return
    }
    if (e.key === 'F11' || (e.key === 'Enter' && e.altKey)) {
      e.preventDefault()
      dispatch('fullscreen')
      return
    }
    const map: Record<string, () => void> = {
      ArrowUp: () => dir('up'),
      ArrowDown: () => dir('down'),
      ArrowLeft: () => dir('left'),
      ArrowRight: () => dir('right'),
      Escape: () => dispatch('back'),
      Backspace: () => dispatch('back'),
      PageUp: () => dispatch('l1'),
      PageDown: () => dispatch('r1'),
      q: () => dispatch('l1'),
      e: () => dispatch('r1'),
      y: () => dispatch('y'),
      x: () => dispatch('x'),
      m: () => dispatch('start'),
      F1: () => dispatch('start')
    }
    const fn = map[e.key]
    if (fn && !e.metaKey && !e.ctrlKey) {
      e.preventDefault()
      fn()
    }
  }
  window.addEventListener('keydown', onKey)
  let mx = -1
  let my = -1
  // (a tap also sends mouse events after it: they do not count as the mouse)
  let touchedAt = 0
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') {
      touchedAt = Date.now()
      noteTouch()
    }
  })
  const byMouse = (): boolean => Date.now() - touchedAt > 800
  window.addEventListener('mousemove', (e) => {
    if (!byMouse()) return
    if (mx >= 0 && Math.abs(e.screenX - mx) + Math.abs(e.screenY - my) > 12) noteKeyboard()
    mx = e.screenX
    my = e.screenY
  })
  window.addEventListener('mousedown', () => byMouse() && noteKeyboard())
  window.addEventListener('gamepadconnected', (e) => connectSubs.forEach((f) => f(e.gamepad)))

  // gamepads (standard mapping): 0 bottom, 1 right, 2 left, 3 top, 4 L1, 5 R1, 8 select, 9 start, 12-15 D-pad;
  // axes 0/1 the left stick
  const held = new Map<string, number>()
  // buttons already down when a pad is first seen (or when the window gets the focus back) count only once released:
  // a press meant for the game must never start something here
  const seen = new Set<number>()
  let focused = document.hasFocus()
  let holdFrom = 0
  let holdDone = false
  const fire = (key: string, down: boolean, now: number, run: () => void, repeat = false): void => {
    const since = held.get(key)
    if (!down) {
      held.delete(key)
      return
    }
    if (since === undefined) {
      held.set(key, now)
      run()
    } else if (since !== Infinity && repeat && now - since > 380) {
      held.set(key, now - 380 + 110) // repeats every 110 ms after 380 ms
      run()
    }
  }
  const poll = (now: number): void => {
    const hasFocus = document.hasFocus()
    if (hasFocus !== focused) {
      focused = hasFocus
      seen.clear()
    }
    let backDown = false
    for (const gp of navigator.getGamepads()) {
      if (!gp || !hasFocus) continue
      const b = (i: number): boolean => !!gp.buttons[i]?.pressed
      const ax = gp.axes[0] ?? 0
      const ay = gp.axes[1] ?? 0
      const p = `${gp.index}:`
      if (!seen.has(gp.index)) {
        seen.add(gp.index)
        const down: Record<string, boolean> = {
          up: b(12) || ay < -0.6, down: b(13) || ay > 0.6, left: b(14) || ax < -0.6, right: b(15) || ax > 0.6,
          s: b(0), e: b(1), w: b(2), n: b(3), l1: b(4), r1: b(5), select: b(8), start: b(9)
        }
        for (const [k, v] of Object.entries(down)) if (v) held.set(p + k, Infinity)
        continue
      }
      if (gp.buttons.some((x) => x.pressed) || Math.abs(ax) > 0.6 || Math.abs(ay) > 0.6) notePad(gp)
      const swap = confirmSwapped()
      const okBtn = swap ? 1 : 0
      const backBtn = swap ? 0 : 1
      fire(p + 'up', b(12) || ay < -0.6, now, () => dir('up'), true)
      fire(p + 'down', b(13) || ay > 0.6, now, () => dir('down'), true)
      fire(p + 'left', b(14) || ax < -0.6, now, () => dir('left'), true)
      fire(p + 'right', b(15) || ax > 0.6, now, () => dir('right'), true)
      fire(p + (swap ? 'e' : 's'), b(okBtn), now, confirm)
      fire(p + (swap ? 's' : 'e'), b(backBtn), now, () => {
        holdFrom = now
        holdDone = false
        dispatch('back')
      })
      fire(p + 'w', b(2), now, () => dispatch('x'))
      fire(p + 'n', b(3), now, () => dispatch('y'))
      fire(p + 'l1', b(4), now, () => dispatch('l1'))
      fire(p + 'r1', b(5), now, () => dispatch('r1'))
      fire(p + 'select', b(8), now, () => dispatch('select'))
      fire(p + 'start', b(9), now, () => dispatch('start'))
      if (b(backBtn) && held.get(p + (swap ? 's' : 'e')) !== Infinity) backDown = true
    }
    // holding B on a screen that allows it quits
    const top = stack[stack.length - 1]
    if (backDown && holdFrom && top?.holdQuits && !document.querySelector('.modal')) {
      const v = Math.min(1, (now - holdFrom) / HOLD_MS)
      setHold(v > 0.15 ? v : 0)
      if (v >= 1 && !holdDone) {
        holdDone = true
        setHold(0)
        global('quit')
      }
    } else {
      if (!backDown) holdFrom = 0
      setHold(0)
    }
    requestAnimationFrame(poll)
  }
  requestAnimationFrame(poll)
}

/** The app's handler for what the screens leave: the quick menu, full screen, quit. */
export function setGlobalPad(fn: Handler): void {
  global = fn
  start()
}

/**
 * Gets the actions while the component is the newest to listen. A focused element can take left / right itself (a
 * setting's value) by having data-nav-lr: then they come here instead of moving the focus.
 */
export function usePad(onAction: Handler, opts: { holdQuits?: boolean } = {}): void {
  const ref = useRef(onAction)
  ref.current = onAction
  const holdQuits = !!opts.holdQuits
  useEffect(() => {
    start()
    const e: Entry = { fn: ref, holdQuits }
    stack.push(e)
    return () => {
      const i = stack.indexOf(e)
      if (i >= 0) stack.splice(i, 1)
    }
  }, [holdQuits])
}
