import { useEffect, useRef, useState } from 'react'
import type { DiscInfo } from '@shared/types'
import { Footer } from '../components/Footer'
import { focusFirst, usePad } from '../nav'
import { api, type Ctx } from '../state'

// The setup's own steps ([1/4] .. [4/4]), after the launcher's download (step 0).
const STEPS = ['Download the sources', 'Check your system', 'Check your disc image', "Translate the game's code", 'Build the game']

export function Install({ ctx }: { ctx: Ctx }): React.JSX.Element {
  const g = ctx.games.find((x) => x.id === ctx.selected)!
  const s = ctx.statuses[g.id]
  const t = ctx.tasks[g.id]
  const [disc, setDisc] = useState<DiscInfo | null>(null)
  const [dir, setDir] = useState<string>(s?.dir ?? '')
  const [showLog, setShowLog] = useState(false)
  const logRef = useRef<HTMLPreElement>(null)
  const running = !!t && !t.done

  useEffect(() => {
    if (!dir) void api.defaultDir(g.id).then(setDir)
    if (s?.iso && !disc) void api.checkDisc(s.iso).then(setDisc)
    focusFirst()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.id])

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [t?.log.length, showLog])

  usePad((a) => {
    if (a === 'back') ctx.go('library')
    if (a === 'x') setShowLog((v) => !v)
  })

  const pickIso = async (): Promise<void> => {
    const d = await api.pickIso()
    if (!d) return
    setDisc(d)
    if (d.supported && d.gameId && d.gameId !== g.id) ctx.toast(`That disc is ${ctx.games.find((x) => x.id === d.gameId)?.fullTitle}: switched to it.`)
    if (d.supported && d.gameId && d.gameId !== g.id) ctx.select(d.gameId)
  }

  const pickDir = async (): Promise<void> => {
    const d = await api.pickFolder()
    if (d) setDir(d)
  }

  const locate = async (): Promise<void> => {
    const d = await api.pickFolder()
    if (!d) return
    try {
      await api.locate(g.id, d)
      await ctx.refresh(g.id)
      setDir(d)
      ctx.toast('Folder found. If the game is not built yet, start the install to build it.')
    } catch (e) {
      ctx.toast((e as Error).message)
    }
  }

  const start = async (): Promise<void> => {
    if (!disc?.supported) return
    try {
      await api.install(g.id, disc.path, dir || undefined)
      await ctx.refresh(g.id)
    } catch (e) {
      ctx.toast((e as Error).message)
    }
  }

  // which step is current: 0 the download, then the setup's [n/N]
  const cur = t?.step ? t.step.n : running ? 0 : -1
  const stepState = (i: number): string => {
    if (!t) return 'next'
    if (t.done && t.done.ok) return 'done'
    if (i < cur) return 'done'
    if (i === cur) return t.done && !t.done.ok ? 'fail' : 'now'
    return 'next'
  }
  const detail = (i: number): string => {
    if (i === 0) return s?.hasSources ? 'Already here' : g.repo ?? ''
    if (i === 2) return disc ? disc.message : 'Not chosen yet'
    if (i === cur && t?.step?.message) return t.step.message
    return ''
  }

  return (
    <div className="screen">
      <header className="head">
        <div className="col" style={{ gap: 2 }}>
          <span className="label" style={{ color: g.accent }}>
            Install
          </span>
          <span className="t">{g.fullTitle}</span>
        </div>
        <span className="muted" style={{ marginLeft: 'auto' }}>
          {running ? (t?.step ? `Step ${t.step.n} of ${t.step.total}` : 'Starting') : t?.done ? (t.done.ok ? 'Finished' : 'Stopped') : 'Ready to start'}
        </span>
      </header>

      <div className="body">
        <ol className="steps" aria-label="Install steps">
          {STEPS.map((name, i) => {
            const stt = stepState(i)
            return (
              <li key={name} className={'step ' + stt}>
                <span className="badge">{stt === 'done' ? '✓' : stt === 'fail' ? '!' : i + 1}</span>
                <span className="col" style={{ gap: 4 }}>
                  <span className="st-title">{name}</span>
                  {detail(i) && <span className="st-detail">{detail(i)}</span>}
                </span>
              </li>
            )
          })}
        </ol>

        <section className="col grow" style={{ gap: 16 }}>
          {!running && !t?.done && (
            <div className="panel col" style={{ padding: 24, gap: 16 }}>
              <span className="label">Your disc image</span>
              <div className="row">
                <button className="btn" data-nav data-autofocus onClick={() => void pickIso()}>
                  {disc ? 'Choose another .iso' : 'Choose your .iso'}
                </button>
                {disc && (
                  <span style={{ color: disc.supported ? 'var(--ok)' : 'var(--bad)' }}>
                    {disc.supported ? '✓ ' : ''}
                    {disc.message}
                  </span>
                )}
              </div>
              {g.disc && <span className="faint">Supported: {g.disc.region} · {g.disc.serial}{g.disc.versions.length ? ` v${g.disc.versions.join(', ')}` : ''}. A plain .iso dump of your own disc.</span>}
              <span className="label" style={{ marginTop: 8 }}>
                Install folder
              </span>
              <div className="row">
                <span className="mono" style={{ fontSize: 13, wordBreak: 'break-all' }}>
                  {dir}
                </span>
              </div>
              <div className="row">
                <button className="btn small" data-nav onClick={() => void pickDir()} disabled={!!s?.hasSources}>
                  Change folder
                </button>
                <button className="btn small" data-nav onClick={() => void locate()}>
                  Use an existing folder
                </button>
              </div>
              <div className="row" style={{ marginTop: 8 }}>
                <button className="btn primary" data-nav disabled={!disc?.supported} onClick={() => void start()}>
                  Start install
                </button>
                <span className="faint">Runs once: about 10 to 30 minutes. The setup tells you if something is missing.</span>
              </div>
            </div>
          )}

          {(running || t?.done) && (
            <div className="panel col" style={{ padding: 24, gap: 14 }}>
              <div className="row" style={{ alignItems: 'baseline' }}>
                <span className="t" style={{ fontFamily: 'var(--display)', fontSize: 24, fontWeight: 500 }}>
                  {t?.done ? t.done.message : (t?.step?.message ?? STEPS[0])}
                </span>
                {t?.percent != null && !t.done && (
                  <span style={{ marginLeft: 'auto', fontFamily: 'var(--display)', fontSize: 24, color: 'var(--accent)' }}>{t.percent}%</span>
                )}
              </div>
              {!t?.done && (
                <div className={'bar' + (t?.percent == null ? ' indeterminate' : '')}>
                  <div style={{ width: `${t?.percent ?? 0}%` }} />
                </div>
              )}
              <div className="row">
                {running && (
                  <button className="btn small" data-nav data-autofocus onClick={() => void api.cancel(g.id)}>
                    Cancel
                  </button>
                )}
                {t?.done && (
                  <button className="btn primary" data-nav data-autofocus onClick={() => ctx.go('library')}>
                    Back to the library
                  </button>
                )}
                {running && <span className="faint">You can go back to the library: the install keeps going.</span>}
                {running && (
                  <button className="btn small" data-nav onClick={() => ctx.go('library')} style={{ marginLeft: 'auto' }}>
                    Back to the library
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="log">
            <div className="lh">
              <span className="label">Log</span>
              <button className="btn small" data-nav style={{ marginLeft: 'auto', height: 28 }} onClick={() => setShowLog((v) => !v)}>
                {showLog ? 'Last lines' : 'Show all'}
              </button>
            </div>
            <pre ref={logRef}>{(showLog ? t?.log : t?.log.slice(-12))?.join('\n') ?? ''}</pre>
          </div>
        </section>
      </div>

      <Footer hints={[{ key: 'A', text: 'Select' }, { key: 'B', text: running ? 'Library (keeps going)' : 'Back' }, { key: 'X', text: 'Log' }]} />
    </div>
  )
}
