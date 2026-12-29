// The on-screen keyboard: keys a controller moves between (A types), a field the real keyboard can type in too.
import { useRef, useState } from 'react'
import { useT } from '../prefs'

const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl:', 'zxcvbnm-_.', '/\\~ ']

/** `label`: what the field holds (a path unless said). */
export function Keyboard({ initial, onDone, label }: { initial: string; onDone: (value: string) => void; label?: string }): React.JSX.Element {
  const t = useT()
  const [value, setValue] = useState(initial)
  const [upper, setUpper] = useState(false)
  const field = useRef<HTMLInputElement>(null)

  const type = (c: string): void => setValue((v) => v + (upper ? c.toUpperCase() : c))

  return (
    <div className="osk">
      <input
        ref={field}
        className="osk-field mono"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onDone(value)
        }}
        spellCheck={false}
        aria-label={label ?? t('fb.path')}
      />
      {ROWS.map((r, i) => (
        <div className="osk-row" key={r}>
          {[...r].map((c, j) => (
            <button key={c} className={'osk-key' + (c === ' ' ? ' space' : '')} data-nav data-autofocus={i === 1 && j === 0 ? '' : undefined} onClick={() => type(c)}>
              {c === ' ' ? t('osk.space') : upper ? c.toUpperCase() : c}
            </button>
          ))}
        </div>
      ))}
      <div className="osk-row">
        <button className={'osk-key wide' + (upper ? ' on' : '')} data-nav onClick={() => setUpper((u) => !u)}>
          ⇧ {t('osk.shift')}
        </button>
        <button className="osk-key wide" data-nav onClick={() => setValue((v) => v.slice(0, -1))}>
          ⌫ {t('osk.delete')}
        </button>
        <button className="osk-key wide" data-nav onClick={() => setValue('')}>
          {t('osk.clear')}
        </button>
        <button className="osk-key wide ok" data-nav onClick={() => onDone(value)}>
          {t('common.ok')}
        </button>
      </div>
    </div>
  )
}
