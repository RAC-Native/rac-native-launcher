// Dialogs over the screens: the focus stays inside (nav.ts moves it within the last .modal), B / Esc closes, and the
// screen under them gets no buttons. ask() is a question with a few answers, awaited from anywhere.
import { useEffect, useSyncExternalStore } from 'react'
import { focusFirst, usePad, type PadAction } from '../nav'
import { Glyph } from './Glyph'
import { useT } from '../prefs'

/** A dialog's frame: takes every button while open; B / Esc calls onBack. `onConfirm`: Enter's, for a field that is typed in (the
 * field itself calls it at that key); shown beside Close, both of them for the mouse too. */
export function Modal({ title, onBack, children, wide, onAction, onConfirm }: { title: string; onBack: () => void; children: React.ReactNode; wide?: boolean; onAction?: (a: PadAction) => void; onConfirm?: () => void }): React.JSX.Element {
  const t = useT()
  usePad((a) => {
    if (a === 'back') onBack()
    else onAction?.(a)
    return true
  })
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    requestAnimationFrame(() => focusFirst())
    return () => prev?.focus?.()
  }, [])
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onBack()}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-title">{title}</div>
        {children}
        <div className="modal-foot">
          {onConfirm && (
            <button className="hint" onClick={onConfirm}>
              <Glyph act="confirm" />
              {t('common.confirm')}
            </button>
          )}
          <button className="hint" onClick={onBack}>
            <Glyph act="back" />
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
  )
}

interface Question {
  title: string
  text: string
  answers: string[]
  resolve: (i: number) => void
}
let current: Question | null = null
const subs = new Set<() => void>()
const set = (q: Question | null): void => {
  current = q
  subs.forEach((f) => f())
}

/** Shows a question; resolves with the chosen answer's index, or -1 when closed with B / Esc. */
export function ask(title: string, text: string, answers: string[]): Promise<number> {
  return new Promise((resolve) => {
    current?.resolve(-1)
    set({ title, text, answers, resolve })
  })
}

/** Where ask()'s questions show (once, in the app). */
export function Questions(): React.JSX.Element | null {
  const q = useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => current
  )
  if (!q) return null
  const answer = (i: number): void => {
    set(null)
    q.resolve(i)
  }
  return (
    <Modal title={q.title} onBack={() => answer(-1)}>
      <p className="modal-text">{q.text}</p>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
        {q.answers.map((a, i) => (
          <button key={a} className={'btn' + (i === 0 ? ' primary small-primary' : '')} data-nav data-autofocus={i === 0 ? '' : undefined} onClick={() => answer(i)}>
            {a}
          </button>
        ))}
      </div>
    </Modal>
  )
}
