// A button's picture for the input in use: the keyboard's key, or the controller's own button (Xbox, PlayStation,
// Nintendo, Steam Deck). Drawn here (shapes and letters), no logos.
import { useInput, type Family } from '../input'

export type Act = 'confirm' | 'back' | 'x' | 'y' | 'shoulders' | 'l1' | 'r1' | 'updown' | 'leftright' | 'dpad' | 'start' | 'select'

type Pos = 's' | 'e' | 'w' | 'n'

const FACE: Record<Family, Record<Pos, { label: string; color?: string }>> = {
  xbox: { s: { label: 'A', color: '#5bd18a' }, e: { label: 'B', color: '#ff6a5a' }, w: { label: 'X', color: '#5aa8ff' }, n: { label: 'Y', color: '#ffd24a' } },
  playstation: { s: { label: 'cross', color: '#8fb4ff' }, e: { label: 'circle', color: '#ff7a8a' }, w: { label: 'square', color: '#ff9ad8' }, n: { label: 'triangle', color: '#3ee0c8' } },
  nintendo: { s: { label: 'B' }, e: { label: 'A' }, w: { label: 'Y' }, n: { label: 'X' } },
  deck: { s: { label: 'A' }, e: { label: 'B' }, w: { label: 'X' }, n: { label: 'Y' } }
}
const SHOULDER: Record<Family, [string, string]> = { xbox: ['LB', 'RB'], playstation: ['L1', 'R1'], nintendo: ['L', 'R'], deck: ['L1', 'R1'] }
const START: Record<Family, string> = { xbox: 'menu', playstation: 'OPTIONS', nintendo: '+', deck: 'menu' }
const SELECT: Record<Family, string> = { xbox: 'view', playstation: 'CREATE', nintendo: '−', deck: 'view' }

const KEYS: Record<Act, string> = {
  confirm: 'Enter',
  back: 'Esc',
  x: 'X',
  y: 'Y',
  shoulders: 'Q / E',
  l1: 'Q',
  r1: 'E',
  updown: '↑↓',
  leftright: '←→',
  dpad: '↑↓←→',
  start: 'M',
  select: 'F11'
}

function PsShape({ name, color }: { name: string; color: string }): React.JSX.Element {
  const c = { fill: 'none', stroke: color, strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      {name === 'cross' && <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" {...c} />}
      {name === 'circle' && <circle cx="6" cy="6" r="4" {...c} />}
      {name === 'square' && <rect x="2.2" y="2.2" width="7.6" height="7.6" {...c} />}
      {name === 'triangle' && <path d="M6 2l4.3 7.6H1.7z" {...c} />}
    </svg>
  )
}

function MenuIcon({ kind }: { kind: 'menu' | 'view' }): React.JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
      {kind === 'menu' ? <path d="M2 3h8M2 6h8M2 9h8" /> : <><rect x="1.5" y="1.5" width="6" height="5" /><rect x="4.5" y="5.5" width="6" height="5" /></>}
    </svg>
  )
}

function Dpad({ dirs }: { dirs: string }): React.JSX.Element {
  const on = (d: string): string => (dirs.includes(d) ? 'currentColor' : 'rgba(147,163,196,0.35)')
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="6" y="1" width="4" height="5" rx="1" fill={on('u')} />
      <rect x="6" y="10" width="4" height="5" rx="1" fill={on('d')} />
      <rect x="1" y="6" width="5" height="4" rx="1" fill={on('l')} />
      <rect x="10" y="6" width="5" height="4" rx="1" fill={on('r')} />
    </svg>
  )
}

function face(family: Family, pos: Pos): React.JSX.Element {
  const f = FACE[family][pos]
  const round = family !== 'deck'
  if (family === 'playstation') {
    return (
      <span className="key face" data-family={family}>
        <PsShape name={f.label} color={f.color!} />
      </span>
    )
  }
  return (
    <span className={'key face' + (round ? '' : ' square')} data-family={family} style={f.color ? { color: f.color, borderColor: f.color } : undefined}>
      {f.label}
    </span>
  )
}

/** One button's picture. */
export function Glyph({ act }: { act: Act }): React.JSX.Element {
  const { mode, family, swap } = useInput()
  if (mode === 'keyboard') return <span className="key">{KEYS[act]}</span>
  switch (act) {
    case 'confirm':
      return face(family, swap ? 'e' : 's')
    case 'back':
      return face(family, swap ? 's' : 'e')
    case 'x':
      return face(family, 'w')
    case 'y':
      return face(family, 'n')
    case 'l1':
      return <span className="key shoulder">{SHOULDER[family][0]}</span>
    case 'r1':
      return <span className="key shoulder">{SHOULDER[family][1]}</span>
    case 'shoulders':
      return (
        <span className="glyphs">
          <span className="key shoulder">{SHOULDER[family][0]}</span>
          <span className="key shoulder">{SHOULDER[family][1]}</span>
        </span>
      )
    case 'updown':
      return <span className="key dpad"><Dpad dirs="ud" /></span>
    case 'leftright':
      return <span className="key dpad"><Dpad dirs="lr" /></span>
    case 'dpad':
      return <span className="key dpad"><Dpad dirs="udlr" /></span>
    case 'start':
    case 'select': {
      const v = (act === 'start' ? START : SELECT)[family]
      return <span className="key shoulder">{v === 'menu' || v === 'view' ? <MenuIcon kind={v} /> : v}</span>
    }
  }
}
