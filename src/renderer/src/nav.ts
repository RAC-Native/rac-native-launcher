// Controller and keyboard navigation: the D-pad / left stick / arrow keys move the focus between [data-nav] elements
// by where they are on screen; A / Enter presses the focused one; the other buttons are actions for the screen.
import { useEffect, useRef } from 'react'
import { sfx } from './sound'

export type PadAction = 'back' | 'y' | 'x' | 'l1' | 'r1' | 'start' | 'left' | 'right'
type Dir = 'up' | 'down' | 'left' | 'right'

function navigable(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-nav]')).filter((el) => {
    if ((el as HTMLButtonElement).disabled) return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  })
}

/** Focuses the screen's [data-autofocus] element, else its first navigable one. */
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

/**
 * Listens to the keyboard and the gamepads. `onAction` gets the screen's buttons; a focused element can take
 * left / right itself (a setting's value) by having data-nav-lr: then they go to `onAction` instead of moving.
 */
export function usePad(onAction: (a: PadAction) => void): void {
  const ref = useRef(onAction)
  ref.current = onAction

  useEffect(() => {
    // the actions' sounds: back, the shoulder buttons (another game, another page), a setting's value
    const act = (a: PadAction): void => {
      if (a === 'back') sfx('back')
      else if (a === 'l1' || a === 'r1') sfx('course')
      else if (a === 'left' || a === 'right') sfx('tick')
      ref.current(a)
    }
    const lr = (): boolean => !!(document.activeElement as HTMLElement | null)?.hasAttribute('data-nav-lr')
    const dir = (d: Dir): void => {
      if ((d === 'left' || d === 'right') && lr()) act(d)
      else moveFocus(d)
    }
    const onKey = (e: KeyboardEvent): void => {
      const map: Record<string, () => void> = {
        ArrowUp: () => dir('up'),
        ArrowDown: () => dir('down'),
        ArrowLeft: () => dir('left'),
        ArrowRight: () => dir('right'),
        Escape: () => act('back'),
        Backspace: () => act('back'),
        PageUp: () => act('l1'),
        PageDown: () => act('r1'),
        q: () => act('l1'),
        e: () => act('r1'),
        y: () => act('y'),
        x: () => act('x')
      }
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      const fn = map[e.key]
      if (fn) {
        e.preventDefault()
        fn()
      }
    }
    window.addEventListener('keydown', onKey)

    // gamepads (standard mapping): 0 A, 1 B, 2 X, 3 Y, 4 L1, 5 R1, 9 start, 12-15 D-pad; axes 0/1 the left stick
    const held = new Map<string, number>()
    // buttons already down when a pad is first seen (or when the window gets the focus back) count only once released:
    // a press meant for the game must never start something here
    const seen = new Set<number>()
    let focused = document.hasFocus()
    let raf = 0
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
      for (const gp of navigator.getGamepads()) {
        if (!gp) continue
        if (!hasFocus) continue
        if (!seen.has(gp.index)) {
          seen.add(gp.index)
          const ax = gp.axes[0] ?? 0
          const ay = gp.axes[1] ?? 0
          const down: Record<string, boolean> = {
            up: !!gp.buttons[12]?.pressed || ay < -0.6, down: !!gp.buttons[13]?.pressed || ay > 0.6,
            left: !!gp.buttons[14]?.pressed || ax < -0.6, right: !!gp.buttons[15]?.pressed || ax > 0.6,
            a: !!gp.buttons[0]?.pressed, b: !!gp.buttons[1]?.pressed, x: !!gp.buttons[2]?.pressed, y: !!gp.buttons[3]?.pressed,
            l1: !!gp.buttons[4]?.pressed, r1: !!gp.buttons[5]?.pressed, start: !!gp.buttons[9]?.pressed
          }
          for (const [k, v] of Object.entries(down)) if (v) held.set(`${gp.index}:${k}`, Infinity)
          continue
        }
        const b = (i: number): boolean => !!gp.buttons[i]?.pressed
        const ax = gp.axes[0] ?? 0
        const ay = gp.axes[1] ?? 0
        const p = `${gp.index}:`
        fire(p + 'up', b(12) || ay < -0.6, now, () => dir('up'), true)
        fire(p + 'down', b(13) || ay > 0.6, now, () => dir('down'), true)
        fire(p + 'left', b(14) || ax < -0.6, now, () => dir('left'), true)
        fire(p + 'right', b(15) || ax > 0.6, now, () => dir('right'), true)
        fire(p + 'a', b(0), now, () => (document.activeElement as HTMLElement | null)?.click())
        fire(p + 'b', b(1), now, () => act('back'))
        fire(p + 'x', b(2), now, () => act('x'))
        fire(p + 'y', b(3), now, () => act('y'))
        fire(p + 'l1', b(4), now, () => act('l1'))
        fire(p + 'r1', b(5), now, () => act('r1'))
        fire(p + 'start', b(9), now, () => act('start'))
      }
      raf = requestAnimationFrame(poll)
    }
    raf = requestAnimationFrame(poll)
    return () => {
      window.removeEventListener('keydown', onKey)
      cancelAnimationFrame(raf)
    }
  }, [])
}
