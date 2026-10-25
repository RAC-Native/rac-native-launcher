import { useEffect, useRef, useState } from 'react'
import { Footer } from '../components/Footer'
import { focusFirst, usePad } from '../nav'
import { api, type Ctx } from '../state'

export function Update({ ctx }: { ctx: Ctx }): React.JSX.Element {
  const g = ctx.games.find((x) => x.id === ctx.selected)!
  const s = ctx.statuses[g.id]
  const u = ctx.updates[g.id]
  const t = ctx.tasks[g.id]
  const running = !!t && !t.done && t.kind === 'update'
  const [checking, setChecking] = useState(false)
  const logRef = useRef<HTMLPreElement>(null)

  useEffect(() => focusFirst(), [running, !!t?.done])
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [t?.log.length])

  usePad((a) => {
    if (a === 'back') ctx.go('library')
  })

  const start = async (): Promise<void> => {
    try {
      await api.update(g.id)
      await ctx.refresh(g.id)
    } catch (e) {
      ctx.toast((e as Error).message)
    }
  }

  const recheck = async (): Promise<void> => {
    setChecking(true)
    await ctx.refresh(g.id)
    setChecking(false)
  }

  return (
    <div className="screen">
      <header className="head">
        <div className="col" style={{ gap: 2 }}>
          <span className="label" style={{ color: u?.available ? 'var(--warn)' : g.accent }}>
            {u?.available ? 'Update available' : 'Update'}
          </span>
          <span className="t">{g.fullTitle}</span>
        </div>
        <span className="chip" style={{ marginLeft: 'auto', height: 32 }}>
          {u?.head ?? 'no git'} {u?.commits.length ? `→ ${u.commits[0].hash} · ${u.commits.length} changes` : ''}
        </span>
      </header>

      <div className="body">
        <section className="col grow scroll" aria-label="Changes">
          <span className="label">What changes</span>
          {!u && <div className="msg muted">Checking...</div>}
          {u?.error && <div className="msg bad">{u.error}</div>}
          {u && !u.available && !u.error && <div className="msg good">Up to date.</div>}
          {u?.commits.map((c) => (
            <div className="change" key={c.hash}>
              <span className="h">{c.hash}</span>
              <span>{c.subject}</span>
            </div>
          ))}
          {u?.rebuildDue.map((r) => (
            <div className="change" key={r}>
              <span className="h">SETUP</span>
              <span>{r}</span>
            </div>
          ))}
        </section>

        <aside className="col" style={{ width: 400, flexShrink: 0, gap: 16 }}>
          <div className="panel col" style={{ padding: 24, gap: 14, borderColor: running ? 'var(--accent)' : undefined }}>
            <span style={{ fontFamily: 'var(--display)', fontSize: 22, fontWeight: 500 }}>
              {running ? (t?.step?.message ?? 'Updating') : t?.done && t.kind === 'update' ? t.done.message : 'Ready to update'}
            </span>
            {running && (
              <div className={'bar' + (t?.percent == null ? ' indeterminate' : '')}>
                <div style={{ width: `${t?.percent ?? 0}%` }} />
              </div>
            )}
            <span className="muted" style={{ fontSize: 14 }}>
              Runs the game's own setup --update: downloads the changes, translates the code again if needed and rebuilds.
            </span>
            <div className="row">
              {!running && (
                <button className="btn primary" data-nav data-autofocus disabled={!s?.hasSources || s?.running} onClick={() => void start()}>
                  Update now
                </button>
              )}
              {running && (
                <button className="btn" data-nav data-autofocus onClick={() => void api.cancel(g.id)}>
                  Cancel
                </button>
              )}
              <button className="btn" data-nav onClick={() => void recheck()} disabled={checking || running}>
                {checking ? 'Checking...' : 'Check again'}
              </button>
            </div>
            {s?.running && <span className="faint">Close the game to update it.</span>}
          </div>
          <div className="panel" style={{ padding: '16px 20px', fontSize: 14, color: 'var(--muted)', lineHeight: 1.5 }}>
            Your saves and settings are kept. If the build fails, the previous version stays installed.
          </div>
          {t && t.kind === 'update' && (
            <div className="log" style={{ minHeight: 160 }}>
              <div className="lh">
                <span className="label">Log</span>
              </div>
              <pre ref={logRef}>{t.log.slice(-200).join('\n')}</pre>
            </div>
          )}
        </aside>
      </div>

      <Footer hints={[{ key: 'A', text: 'Select' }, { key: 'B', text: 'Back' }]} />
    </div>
  )
}
