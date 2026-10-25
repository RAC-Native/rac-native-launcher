// Steam's library pictures (portrait, wide, hero, logo, icon) for a game or the launcher, drawn with the map's own
// planets and fonts; the main process captures the page once window.artReady is set.
import { useEffect, useState } from 'react'
import type { GameManifest } from '@shared/types'
import { MysteryPlanet, Planet } from './Planet'
import { planetFor } from '../state'
import { gt, t } from '../prefs'
import iconSvg from '../../../../build/icon.svg?raw'

type Kind = 'portrait' | 'wide' | 'hero' | 'logo' | 'icon'

declare global {
  interface Window {
    artReady?: boolean
  }
}

/** Fixed stars (a seeded sequence: the same picture every time). */
function Starfield({ w, h, n }: { w: number; h: number; n: number }): React.JSX.Element {
  let seed = 7
  const rnd = (): number => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const stars = Array.from({ length: n }, () => ({ x: rnd() * w, y: rnd() * h, r: 0.4 + rnd() * 1.4, o: 0.25 + rnd() * 0.7 }))
  return (
    <svg width={w} height={h} style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
      {stars.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={s.o} />
      ))}
    </svg>
  )
}

function Title({ g, size, align = 'left' }: { g: GameManifest | null; size: number; align?: 'left' | 'center' }): React.JSX.Element {
  const [a, b] = g ? (g.fullTitle.includes(': ') ? g.fullTitle.split(': ') : [g.fullTitle, '']) : ['RAC Native', 'Launcher']
  return (
    <div style={{ textAlign: align, lineHeight: 1, fontFamily: 'var(--display)' }}>
      <div style={{ fontSize: size, fontWeight: 600, letterSpacing: -1, color: '#fff', textShadow: '0 4px 24px rgba(0,0,0,0.6)' }}>{a}</div>
      {b && <div style={{ fontSize: size * 0.62, fontWeight: 500, marginTop: size * 0.18, color: g?.accent ?? '#FF8A1F', textShadow: '0 4px 18px rgba(0,0,0,0.6)' }}>{b}</div>}
    </div>
  )
}

export function Art({ id, kind }: { id: string; kind: Kind }): React.JSX.Element {
  const [games, setGames] = useState<GameManifest[] | null>(null)
  useEffect(() => {
    void window.launcher.games().then(setGames)
    // (the logo and the icon have a transparent background)
    if (kind === 'logo' || kind === 'icon') document.body.style.background = document.documentElement.style.background = 'transparent'
  }, [kind])
  useEffect(() => {
    if (!games) return
    void document.fonts.ready.then(() => requestAnimationFrame(() => requestAnimationFrame(() => (window.artReady = true))))
  }, [games])
  if (!games) return <div />

  const g = games.find((x) => x.id === id) ?? null
  const cover = g ? planetFor(g) : null
  const big = (size: number): React.JSX.Element =>
    g?.status === 'planned' || !cover ? (
      g ? <MysteryPlanet size={size} /> : <span style={{ width: size, height: size, display: 'block' }} dangerouslySetInnerHTML={{ __html: iconSvg.replace('<svg', `<svg width="${size}" height="${size}"`) }} />
    ) : (
      <Planet look={cover} size={size} />
    )
  const glow = g?.accent ?? '#FF8A1F'
  const bg = `radial-gradient(ellipse at 70% 40%, #12204a 0%, #070b1c 60%, #050814 100%)`
  const page = (w: number, h: number, children: React.ReactNode, transparent = false): React.JSX.Element => (
    <div style={{ width: w, height: h, position: 'relative', overflow: 'hidden', background: transparent ? 'transparent' : bg }}>{children}</div>
  )

  switch (kind) {
    case 'portrait':
      return page(
        600,
        900,
        <>
          <Starfield w={600} h={900} n={140} />
          <div style={{ position: 'absolute', left: 60, right: 40, top: 70 }}>
            <div className="kicker" style={{ color: glow, marginBottom: 18, fontSize: 18 }}>{g ? gt(g, g.kicker) : t('app.sub')}</div>
            <Title g={g} size={62} />
          </div>
          <div style={{ position: 'absolute', left: 60, top: 400, width: 560, height: 560, borderRadius: '50%', background: glow, opacity: 0.12, filter: 'blur(40px)' }} />
          <div style={{ position: 'absolute', left: 90, top: 430 }}>{big(500)}</div>
        </>
      )
    case 'wide':
      return page(
        920,
        430,
        <>
          <Starfield w={920} h={430} n={90} />
          <div style={{ position: 'absolute', left: 50, top: 0, bottom: 0, width: 480, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <Title g={g} size={50} />
          </div>
          <div style={{ position: 'absolute', right: -40, top: 25 }}>{big(400)}</div>
        </>
      )
    case 'hero': {
      // the game's planets along an orbit (the launcher: every game's cover planet)
      const looks = g ? g.planets : games.filter((x) => x.status === 'available').map((x) => planetFor(x))
      return page(
        1920,
        620,
        <>
          <Starfield w={1920} h={620} n={260} />
          <svg width="1920" height="620" style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
            <path d="M-40 520 C 500 220, 1400 220, 1960 520" fill="none" stroke="#29D3C9" strokeOpacity="0.4" strokeWidth="3" strokeDasharray="4 14" />
          </svg>
          {looks.map((pl, i) => {
            const f = looks.length === 1 ? 0.5 : i / (looks.length - 1)
            const x = 160 + f * 1600
            const y = 520 - 4 * f * (1 - f) * 250
            const size = 90 + 4 * f * (1 - f) * 150
            return (
              <div key={pl.id} style={{ position: 'absolute', left: x - size / 2, top: y - size / 2 }}>
                <Planet look={pl} size={size} />
              </div>
            )
          })}
        </>
      )
    }
    case 'logo':
      return page(
        1280,
        400,
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Title g={g} size={110} align="center" />
        </div>,
        true
      )
    case 'icon':
      return page(256, 256, <div style={{ position: 'absolute', inset: 8 }}>{big(240)}</div>, true)
  }
}
