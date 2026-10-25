import { useEffect, useMemo, useState } from 'react'
import type { SettingDef } from '@shared/types'
import { Footer } from '../components/Footer'
import { focusFirst, usePad } from '../nav'
import { api, type Ctx } from '../state'

export function Settings({ ctx }: { ctx: Ctx }): React.JSX.Element {
  const g = ctx.games.find((x) => x.id === ctx.selected)!
  const s = ctx.statuses[g.id]
  const defs = g.settings ?? []
  const pages = useMemo(() => [...new Set(defs.map((d) => d.page)), 'Folders'], [defs])
  const [page, setPage] = useState(pages[0])
  const [values, setValues] = useState<Record<string, string>>({})
  const [focused, setFocused] = useState<string | null>(null)

  useEffect(() => {
    if (defs.length) void api.readSettings(g.id).then(setValues).catch(() => setValues({}))
  }, [g.id, defs.length])
  useEffect(() => focusFirst(), [page])

  const index = (d: SettingDef): number => {
    const raw = values[d.key]
    const n = raw === undefined ? d.default : parseInt(raw, 10) - (d.first ?? 0)
    return Number.isFinite(n) ? Math.min(Math.max(n, 0), d.values.length - 1) : d.default
  }

  const change = (d: SettingDef, by: number): void => {
    const i = index(d)
    const n = Math.min(Math.max(i + by, 0), d.values.length - 1)
    if (n === i) return
    const v = String(n + (d.first ?? 0))
    setValues((old) => ({ ...old, [d.key]: v }))
    api.writeSettings(g.id, { [d.key]: v }).catch((e: Error) => ctx.toast(e.message))
  }

  const reset = (): void => {
    const all: Record<string, string> = {}
    for (const d of defs.filter((x) => x.page === page)) all[d.key] = String(d.default + (d.first ?? 0))
    setValues((old) => ({ ...old, ...all }))
    api.writeSettings(g.id, all).catch((e: Error) => ctx.toast(e.message))
  }

  const turn = (by: number): void => {
    const i = pages.indexOf(page)
    setPage(pages[(i + by + pages.length) % pages.length])
  }

  usePad((a) => {
    if (a === 'back') ctx.go('library')
    else if (a === 'l1') turn(-1)
    else if (a === 'r1') turn(1)
    else if (a === 'x' && page !== 'Folders') reset()
    else if (a === 'left' || a === 'right') {
      const d = defs.find((x) => x.key === focused)
      if (d) change(d, a === 'left' ? -1 : 1)
    }
  })

  const open = (what: 'game' | 'saves' | 'settings'): void => {
    api.open(g.id, what).catch((e: Error) => ctx.toast(e.message))
  }

  const shown = defs.filter((d) => d.page === page)
  const help = defs.find((d) => d.key === focused)

  return (
    <div className="screen">
      <header className="head">
        <div className="col" style={{ gap: 2 }}>
          <span className="label" style={{ color: g.accent }}>
            Settings
          </span>
          <span className="t">{g.fullTitle}</span>
        </div>
        <nav className="tabs" style={{ marginLeft: 'auto' }} aria-label="Pages">
          <span className="chip">L1</span>
          {pages.map((p) => (
            <button key={p} className={'tab' + (p === page ? ' on' : '')} aria-pressed={p === page} onClick={() => setPage(p)}>
              {p}
            </button>
          ))}
          <span className="chip">R1</span>
        </nav>
      </header>

      <div className="body">
        <div className="col grow scroll" role="list">
          {page !== 'Folders' &&
            shown.map((d, i) => {
              const v = index(d)
              return (
                <button
                  key={d.key}
                  role="listitem"
                  className="setting"
                  data-nav
                  data-nav-lr
                  data-sound="tick"
                  data-autofocus={i === 0 ? '' : undefined}
                  onFocus={() => setFocused(d.key)}
                  onClick={() => change(d, v === d.values.length - 1 ? -v : 1)}
                >
                  <span className="n">{d.label}</span>
                  <span className="v">
                    <span className="arr">&#8249;</span>
                    <span className="val">{d.values[v]}</span>
                    <span className="arr">&#8250;</span>
                  </span>
                </button>
              )
            })}
          {page === 'Folders' && (
            <>
              <button className="setting" data-nav data-autofocus onFocus={() => setFocused(null)} onClick={() => open('game')} disabled={!s?.dir}>
                <span className="n">Game folder</span>
                <span className="v mono faint" style={{ fontSize: 12 }}>{s?.dir ?? 'not installed'}</span>
              </button>
              <button className="setting" data-nav onFocus={() => setFocused(null)} onClick={() => open('saves')}>
                <span className="n">Memory card</span>
                <span className="v faint">Open</span>
              </button>
              {g.project && (
                <button className="setting" data-nav onFocus={() => setFocused(null)} onClick={() => open('settings')}>
                  <span className="n">Settings folder</span>
                  <span className="v faint">Open</span>
                </button>
              )}
              <button className="setting" data-nav onFocus={() => setFocused(null)} onClick={() => ctx.go('install')}>
                <span className="n">Disc image</span>
                <span className="v mono faint" style={{ fontSize: 12 }}>{s?.iso ?? 'not chosen'}</span>
              </button>
            </>
          )}
        </div>

        <aside className="col" style={{ width: 380, flexShrink: 0, gap: 16 }}>
          <div className="panel col" style={{ padding: 24, gap: 12 }}>
            <span className="label" style={{ color: 'var(--cyan)' }}>
              {page}
            </span>
            <span style={{ fontFamily: 'var(--display)', fontSize: 22, fontWeight: 500 }}>{help?.label ?? (page === 'Folders' ? 'Folders' : '')}</span>
            <span className="muted" style={{ lineHeight: 1.5 }}>
              {help?.help ?? (page === 'Folders' ? 'Where the game, its memory card and its settings are. The launcher never overwrites saves.' : '')}
            </span>
          </div>
          {defs.length > 0 && (
            <div className="panel col" style={{ padding: '18px 24px', gap: 6 }}>
              <span className="faint" style={{ fontSize: 13 }}>
                Saved to the game's settings.ini, the same file its own Options menu writes. Changes apply the next time the game starts.
              </span>
            </div>
          )}
          {!defs.length && (
            <div className="panel col" style={{ padding: '18px 24px' }}>
              <span className="faint" style={{ fontSize: 13 }}>
                This game's options are in its own Options menu.
              </span>
            </div>
          )}
        </aside>
      </div>

      <Footer
        hints={[
          { key: '↑↓', text: 'Choose' },
          { key: '←→', text: 'Change' },
          { key: 'L1 / R1', text: 'Page' },
          { key: 'B', text: 'Back' }
        ]}
        note={page !== 'Folders' && defs.length ? 'X · Restore this page' : undefined}
      />
    </div>
  )
}
