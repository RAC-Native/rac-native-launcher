import { Glyph, type Act } from './Glyph'
import { useHold } from '../nav'
import { useT } from '../prefs'
import { useInput } from '../input'

export interface Hint {
  act: Act
  text: string
}

/** The buttons the screen answers to, with the pictures of the input in use; while B is held, the quit gauge. */
export function Footer({ hints, note }: { hints: Hint[]; note?: string }): React.JSX.Element {
  const hold = useHold()
  const t = useT()
  const { mode } = useInput()
  // (on a touch screen the buttons are tapped: no controller's pictures, only the quit gauge while B is held)
  if (mode === 'touch' && hold === 0) return <></>
  return (
    <footer className="footer">
      {hints.map((h) => (
        <span className="hint" key={h.act + h.text}>
          <Glyph act={h.act} />
          {h.text}
        </span>
      ))}
      <span className="hint">
        <Glyph act="start" />
        {t('hint.menu')}
      </span>
      {note && <span className="note">{note}</span>}
      {hold > 0 && (
        <span className="hold" role="status">
          <span className="hold-bar" style={{ width: `${hold * 100}%` }} />
          <span className="hold-text">{t('hint.holdQuit')}</span>
        </span>
      )}
    </footer>
  )
}

export function Icon({ name, size = 22 }: { name: 'saves' | 'folder' | 'sliders' | 'play' | 'back' | 'steam' | 'gear' | 'expand' | 'power'; size?: number }): React.JSX.Element {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, 'aria-hidden': true }
  switch (name) {
    case 'saves':
      return (
        <svg {...common}>
          <rect x="5" y="2" width="14" height="20" rx="2" />
          <path d="M9 6h6M9 10h6" />
        </svg>
      )
    case 'folder':
      return (
        <svg {...common}>
          <path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        </svg>
      )
    case 'sliders':
      return (
        <svg {...common}>
          <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
        </svg>
      )
    case 'play':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
          <polygon points="6,3 21,12 6,21" fill="currentColor" />
        </svg>
      )
    case 'back':
      return (
        <svg {...common}>
          <path d="M15 18l-6-6 6-6" />
        </svg>
      )
    case 'steam':
      // (a generic "add to library" mark: a stack of cards and a plus)
      return (
        <svg {...common}>
          <rect x="3" y="7" width="13" height="14" rx="2" />
          <path d="M7 3h11a2 2 0 0 1 2 2v11M9.5 11v6M6.5 14h6" />
        </svg>
      )
    case 'gear':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
        </svg>
      )
    case 'expand':
      return (
        <svg {...common}>
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        </svg>
      )
    case 'power':
      return (
        <svg {...common}>
          <path d="M12 3v9M6.4 6.4a8 8 0 1 0 11.2 0" />
        </svg>
      )
  }
}
