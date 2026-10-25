import { useId } from 'react'
import type { PlanetLook } from '@shared/types'

/** A planet drawn from its look: a base colour and surface layers (bands, land, canyons, ice, city lights, lava, clouds). */
/**
 * `spin`: seconds a turn (0: still). The surface is drawn twice side by side and slides under the fixed shading, so
 * the planet seems to turn; the clouds drift a little faster than the ground.
 */
export function Planet({ look, size, spin = 0 }: { look: PlanetLook; size: number; spin?: number }): React.JSX.Element {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [base, band, land, detail, atmo, hot = '#FF5A1F'] = look.colors
  const o = (k: keyof PlanetLook['layers']): number => look.layers[k] ?? 0
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <clipPath id={`c${uid}`}>
          <circle cx="100" cy="100" r="90" />
        </clipPath>
        <radialGradient id={`s${uid}`} cx="0.32" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#fff" stopOpacity="0.18" />
          <stop offset="0.45" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.72" />
        </radialGradient>
        <pattern id={`p${uid}`} width="7" height="7" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2.5" r="0.8" fill="#FFD27A" />
          <circle cx="5" cy="5.5" r="0.6" fill="#FFF0C0" />
        </pattern>
      </defs>
      <circle cx="100" cy="100" r="95" fill="none" stroke={atmo} strokeWidth="6" opacity="0.18" />
      <g clipPath={`url(#c${uid})`}>
        <circle cx="100" cy="100" r="90" fill={base} />
        <g className={spin ? 'pl-spin' : undefined} style={spin ? { animationDuration: `${spin}s` } : undefined}>
          <g>
                <path
                  d="M0 58 Q100 42 200 60 V78 Q100 64 0 82Z M0 110 Q100 96 200 114 V128 Q100 112 0 132Z M0 150 Q100 138 200 154 V166 Q100 152 0 172Z"
                  fill={band}
                  opacity={o('band')}
                />
                <path
                  d="M28 70 C48 38 92 50 96 76 C100 96 70 112 50 102 C34 96 22 86 28 70Z M108 122 C128 100 172 110 176 136 C178 158 150 172 124 162 C108 154 100 136 108 122Z M118 38 C134 30 156 38 152 54 C146 66 124 62 118 52Z M40 140 C52 128 74 134 72 150 C70 162 50 166 42 156Z"
                  fill={land}
                  opacity={o('land')}
                />
                <path
                  d="M12 96 C44 84 60 112 96 100 S150 78 192 94 M28 136 C60 124 90 152 130 138 S170 124 188 140 M58 54 C80 48 100 66 126 54 M70 172 C96 162 120 178 150 168"
                  fill="none"
                  stroke={detail}
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  opacity={o('canyon')}
                />
                <rect width="200" height="200" fill={`url(#p${uid})`} opacity={o('city')} />
                <path
                  d="M38 58 L58 80 L52 100 L80 122 M120 46 L136 74 L162 84 M98 140 L116 160 L142 166 M150 110 L170 120"
                  fill="none"
                  stroke={hot}
                  strokeWidth="3"
                  strokeLinecap="round"
                  opacity={o('hot')}
                />
          </g>
          <g transform="translate(200 0)">
                <path
                  d="M0 58 Q100 42 200 60 V78 Q100 64 0 82Z M0 110 Q100 96 200 114 V128 Q100 112 0 132Z M0 150 Q100 138 200 154 V166 Q100 152 0 172Z"
                  fill={band}
                  opacity={o('band')}
                />
                <path
                  d="M28 70 C48 38 92 50 96 76 C100 96 70 112 50 102 C34 96 22 86 28 70Z M108 122 C128 100 172 110 176 136 C178 158 150 172 124 162 C108 154 100 136 108 122Z M118 38 C134 30 156 38 152 54 C146 66 124 62 118 52Z M40 140 C52 128 74 134 72 150 C70 162 50 166 42 156Z"
                  fill={land}
                  opacity={o('land')}
                />
                <path
                  d="M12 96 C44 84 60 112 96 100 S150 78 192 94 M28 136 C60 124 90 152 130 138 S170 124 188 140 M58 54 C80 48 100 66 126 54 M70 172 C96 162 120 178 150 168"
                  fill="none"
                  stroke={detail}
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  opacity={o('canyon')}
                />
                <rect width="200" height="200" fill={`url(#p${uid})`} opacity={o('city')} />
                <path
                  d="M38 58 L58 80 L52 100 L80 122 M120 46 L136 74 L162 84 M98 140 L116 160 L142 166 M150 110 L170 120"
                  fill="none"
                  stroke={hot}
                  strokeWidth="3"
                  strokeLinecap="round"
                  opacity={o('hot')}
                />
          </g>
        </g>
        <g fill="#F2F7FF" opacity={o('ice')}>
          <ellipse cx="100" cy="14" rx="74" ry="24" />
          <ellipse cx="100" cy="188" rx="64" ry="20" />
        </g>
        <g className={spin ? 'pl-spin' : undefined} style={spin ? { animationDuration: `${spin * 0.7}s` } : undefined}>
          <g>
                <path
                  d="M8 48 C40 38 70 58 102 48 C122 42 140 50 156 44 M40 118 C70 108 96 124 128 114 M96 84 C120 76 150 88 186 78 M20 164 C50 156 80 172 110 162"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="7"
                  strokeLinecap="round"
                  opacity={o('cloud')}
                />
          </g>
          <g transform="translate(200 0)">
                <path
                  d="M8 48 C40 38 70 58 102 48 C122 42 140 50 156 44 M40 118 C70 108 96 124 128 114 M96 84 C120 76 150 88 186 78 M20 164 C50 156 80 172 110 162"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="7"
                  strokeLinecap="round"
                  opacity={o('cloud')}
                />
          </g>
        </g>
        <circle cx="100" cy="100" r="90" fill={`url(#s${uid})`} />
      </g>
      <circle cx="100" cy="100" r="90.5" fill="none" stroke={atmo} strokeWidth="2.5" opacity="0.8" />
    </svg>
  )
}

/** The uncharted planet of a game still to come: a glossy blue world with a question mark (the games' "unknown" icon). */
/** `mark`: the question mark's size (1: as big as the planet allows). */
export function MysteryPlanet({ size, spin = 0, mark: markScale = 1 }: { size: number; spin?: number; mark?: number }): React.JSX.Element {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const craters = (
    <g fill="#0E78C2" opacity="0.35">
      <ellipse cx="34" cy="120" rx="12" ry="18" />
      <ellipse cx="150" cy="56" rx="10" ry="7" />
      <ellipse cx="160" cy="132" rx="14" ry="10" />
      <ellipse cx="74" cy="168" rx="9" ry="6" />
      <ellipse cx="60" cy="40" rx="7" ry="5" />
    </g>
  )
  const mark = 'M70 82 C62 66 72 46 98 42 C124 38 142 52 140 74 C138 94 118 98 108 110 C102 117 102 124 102 132'
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <clipPath id={`c${uid}`}>
          <circle cx="100" cy="100" r="90" />
        </clipPath>
        <radialGradient id={`b${uid}`} cx="0.38" cy="0.32" r="0.75">
          <stop offset="0" stopColor="#B8F1FF" />
          <stop offset="0.45" stopColor="#3EC0F0" />
          <stop offset="1" stopColor="#0A64B4" />
        </radialGradient>
        <linearGradient id={`y${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF07A" />
          <stop offset="1" stopColor="#E8B800" />
        </linearGradient>
      </defs>
      <circle cx="100" cy="100" r="95" fill="none" stroke="#3EC0F0" strokeWidth="6" opacity="0.18" />
      <g clipPath={`url(#c${uid})`}>
        <circle cx="100" cy="100" r="90" fill={`url(#b${uid})`} />
        <g className={spin ? 'pl-spin' : undefined} style={spin ? { animationDuration: `${spin}s` } : undefined}>
          {craters}
          <g transform="translate(200 0)">{craters}</g>
        </g>
        <ellipse cx="72" cy="52" rx="44" ry="22" fill="#fff" opacity="0.28" transform="rotate(-28 72 52)" />
      </g>
      <circle cx="100" cy="100" r="88" fill="none" stroke="#0D3F86" strokeWidth="7" />
      <g transform={`translate(100 102) scale(${markScale}) translate(-100 -102)`}>
      <g strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d={mark} stroke="#0D3F86" strokeWidth="32" />
        <path d={mark} stroke={`url(#y${uid})`} strokeWidth="20" />
      </g>
      <circle cx="102" cy="160" r="15" fill="#0D3F86" />
      <circle cx="102" cy="160" r="9.5" fill={`url(#y${uid})`} />
      </g>
    </svg>
  )
}
