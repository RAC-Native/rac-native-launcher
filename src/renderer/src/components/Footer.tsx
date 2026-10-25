export interface Hint {
  key: string
  text: string
}

export function Footer({ hints, note }: { hints: Hint[]; note?: string }): React.JSX.Element {
  return (
    <footer className="footer">
      {hints.map((h) => (
        <span className="hint" key={h.key + h.text}>
          <span className="key">{h.key}</span>
          {h.text}
        </span>
      ))}
      {note && <span className="note">{note}</span>}
    </footer>
  )
}

export function Icon({ name, size = 22 }: { name: 'saves' | 'folder' | 'sliders' | 'play' | 'back'; size?: number }): React.JSX.Element {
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
  }
}
