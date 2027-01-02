import { useEffect, useRef, useState } from 'react'
import type { DiscInfo, DiskSpace } from '@shared/types'
import type { Key } from '@shared/i18n'
import { badFolderChar } from '@shared/folder'
import { Footer } from '../components/Footer'
import { FileBrowser } from '../components/FileBrowser'
import { focusFirst, usePad } from '../nav'
import { api, duration, timeLeft, type Ctx } from '../state'
import { inputState } from '../input'
import { getEnv, useT } from '../prefs'

// The setup's own steps ([1/4] .. [4/4]), after the launcher's download (step 0).
const STEPS: Key[] = ['inst.step0', 'inst.step1', 'inst.step2', 'inst.step3', 'inst.step4']

/** A controller (or the Deck) picks files with the launcher's own browser; a mouse with the system's dialog. */
const ownBrowser = (): boolean => inputState().mode === 'pad' || getEnv().steamDeck

export function Install({ ctx }: { ctx: Ctx }): React.JSX.Element {
  const t = useT()
  const g = ctx.games.find((x) => x.id === ctx.selected)!
  const s = ctx.statuses[g.id]
  const task = ctx.tasks[g.id]
  const [disc, setDisc] = useState<DiscInfo | null>(null)
  const [dir, setDir] = useState<string>(s?.dir ?? '')
  const [space, setSpace] = useState<DiskSpace | null>(null)
  const [showLog, setShowLog] = useState(false)
  const [browse, setBrowse] = useState<null | 'iso' | 'folder' | 'locate'>(null)
  const [now, setNow] = useState(Date.now())
  const logRef = useRef<HTMLPreElement>(null)
  const running = !!task && !task.done

  useEffect(() => {
    if (!dir) void api.defaultDir(g.id).then(setDir)
    if (ctx.dropped && ctx.dropped.gameId === g.id) {
      setDisc(ctx.dropped)
      ctx.clearDropped()
    } else if (s?.iso && !disc) void api.checkDisc(s.iso).then(setDisc)
    focusFirst()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.id, ctx.dropped])

  // the free space where the game goes (none needed when its folder is there already)
  useEffect(() => {
    if (!dir || s?.hasSources) return setSpace(null)
    void api.diskSpace(g.id, dir).then(setSpace).catch(() => setSpace(null))
  }, [g.id, dir, s?.hasSources])

  // the clock for the elapsed time and the time left
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [running])

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [task?.log.length, showLog])

  usePad((a) => {
    if (a === 'back') ctx.go('library')
    if (a === 'x') setShowLog((v) => !v)
  })

  const useDisc = (d: DiscInfo): void => {
    setDisc(d)
    if (d.supported && d.gameId && d.gameId !== g.id) {
      ctx.toast(t('inst.switched', { game: ctx.games.find((x) => x.id === d.gameId)?.fullTitle ?? '' }), 'info')
      ctx.select(d.gameId)
    }
  }

  const pickIso = async (): Promise<void> => {
    if (ownBrowser()) return setBrowse('iso')
    const d = await api.pickIso()
    if (d) useDisc(d)
  }

  const pickDir = async (): Promise<void> => {
    if (ownBrowser()) return setBrowse('folder')
    const d = await api.pickFolder()
    if (d) setDir(await api.installDirFor(g.id, d))
  }

  const locateIn = async (d: string): Promise<void> => {
    try {
      await api.locate(g.id, d)
      await ctx.refresh(g.id)
      setDir(d)
      ctx.toast(t('inst.located'), 'info')
    } catch (e) {
      ctx.toast((e as Error).message)
    }
  }

  const locate = async (): Promise<void> => {
    if (ownBrowser()) return setBrowse('locate')
    const d = await api.pickFolder()
    if (d) await locateIn(d)
  }

  const lowSpace = !!space && space.freeGB < space.neededGB
  // (a folder already there is the setup's to judge: one built before a rule came still plays)
  const badChar = api.platform === 'win32' && !s?.hasSources ? badFolderChar(dir) : undefined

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
  const cur = task?.step ? task.step.n : running ? 0 : -1
  const stepState = (i: number): string => {
    if (!task) return 'next'
    if (task.done && task.done.ok) return 'done'
    if (i < cur) return 'done'
    if (i === cur) return task.done && !task.done.ok ? 'fail' : 'now'
    return 'next'
  }
  const detail = (i: number): string => {
    if (i === 0) return s?.hasSources ? t('inst.already') : (g.repo ?? '')
    if (i === 2) return disc ? disc.message : t('inst.notChosen')
    if (i === cur && task?.step?.message) return task.step.message
    return ''
  }

  const left = task && running ? timeLeft(task, now) : null
  const timing = task
    ? running
      ? `${t('inst.elapsed', { t: duration(t, now - task.started) })}${left != null ? ` · ${t('inst.left', { t: duration(t, left) })}` : ''}`
      : task.finished
        ? t('inst.took', { t: duration(t, task.finished - task.started) })
        : ''
    : ''

  return (
    <div className="screen">
      <header className="head">
        <div className="col" style={{ gap: 2 }}>
          <span className="label" style={{ color: g.accent }}>
            {t('lib.install')}
          </span>
          <span className="t">{g.fullTitle}</span>
        </div>
        <span className="muted" style={{ marginLeft: 'auto' }}>
          {running ? (task?.step ? t('inst.stepOf', { n: task.step.n, total: task.step.total }) : t('inst.starting')) : task?.done ? (task.done.ok ? t('inst.finished') : t('inst.stopped')) : t('inst.readyToStart')}
        </span>
      </header>

      <div className="body">
        {/* (a job with more steps than an install, the Wii U card's: these are not its own) */}
        {(task?.step?.total ?? 0) < STEPS.length && (
          <ol className="steps" aria-label={t('inst.steps')}>
            {STEPS.map((name, i) => {
              const stt = stepState(i)
              return (
                <li key={name} className={'step ' + stt}>
                  <span className="badge">{stt === 'done' ? '✓' : stt === 'fail' ? '!' : i + 1}</span>
                  <span className="col" style={{ gap: 4 }}>
                    <span className="st-title">{t(name)}</span>
                    {detail(i) && <span className="st-detail">{detail(i)}</span>}
                  </span>
                </li>
              )
            })}
          </ol>
        )}

        <section className="col grow" style={{ gap: 16 }}>
          {!running && !task?.done && (
            <div className="panel col" style={{ padding: 24, gap: 16 }}>
              <span className="label">{t('inst.yourDisc')}</span>
              <div className="row">
                <button className="btn" data-nav data-autofocus onClick={() => void pickIso()}>
                  {disc ? t('inst.chooseAnother') : t('inst.choose')}
                </button>
                {disc && (
                  <span style={{ color: disc.supported ? 'var(--ok)' : 'var(--bad)' }}>
                    {disc.supported ? '✓ ' : ''}
                    {disc.message}
                  </span>
                )}
              </div>
              {g.disc && (
                <span className="faint">
                  {t('inst.supported', { region: g.disc.region, serial: g.disc.serial, versions: g.disc.versions.length ? ` v${g.disc.versions.join(', ')}` : '' })}
                </span>
              )}
              {!disc && <span className="faint">{t('inst.dropHint')}</span>}
              <span className="label" style={{ marginTop: 8 }}>
                {t('inst.folder')}
              </span>
              <div className="row">
                <span className="mono" style={{ fontSize: 13, wordBreak: 'break-all' }}>
                  {dir}
                </span>
              </div>
              {badChar && <span style={{ color: 'var(--bad)', fontSize: 14 }}>{t('err.badFolder', { dir, char: badChar })}</span>}
              {space && !badChar && (
                <span style={{ color: lowSpace ? 'var(--bad)' : 'var(--muted)', fontSize: 14 }}>
                  {lowSpace ? t('inst.lowSpace', { free: space.freeGB.toFixed(1), need: space.neededGB }) : t('inst.space', { free: space.freeGB.toFixed(1), need: space.neededGB })}
                </span>
              )}
              <div className="row">
                <button className="btn small" data-nav onClick={() => void pickDir()} disabled={!!s?.hasSources}>
                  {t('inst.changeFolder')}
                </button>
                <button className="btn small" data-nav onClick={() => void locate()}>
                  {t('inst.useExisting')}
                </button>
              </div>
              <div className="row" style={{ marginTop: 8 }}>
                <button className="btn primary" data-nav disabled={!disc?.supported || lowSpace || !!badChar} onClick={() => void start()}>
                  {t('inst.start')}
                </button>
                <span className={disc?.supported ? 'faint' : 'muted'}>{disc?.supported || lowSpace ? t('inst.runsOnce') : t('inst.needDisc')}</span>
              </div>
            </div>
          )}

          {(running || task?.done) && (
            <div className="panel col" style={{ padding: 24, gap: 14 }}>
              <div className="row" style={{ alignItems: 'baseline' }}>
                <span className="t" style={{ fontFamily: 'var(--display)', fontSize: 24, fontWeight: 500 }}>
                  {task?.done ? task.done.message : (task?.step?.message ?? t(STEPS[0]))}
                </span>
                {task?.percent != null && !task.done && (
                  <span style={{ marginLeft: 'auto', fontFamily: 'var(--display)', fontSize: 24, color: 'var(--accent)' }}>{task.percent}%</span>
                )}
              </div>
              {!task?.done && (
                <div className={'bar' + (task?.percent == null ? ' indeterminate' : '')}>
                  <div style={{ width: `${task?.percent ?? 0}%` }} />
                </div>
              )}
              {timing && <span className="faint mono" style={{ fontSize: 13 }}>{timing}</span>}
              <div className="row">
                {running && (
                  <button className="btn small" data-nav data-autofocus onClick={() => void api.cancel(g.id)}>
                    {t('common.cancel')}
                  </button>
                )}
                {task?.done && (
                  <button className="btn primary" data-nav data-autofocus onClick={() => ctx.go('library')}>
                    {t('inst.backToLibrary')}
                  </button>
                )}
                {running && <span className="faint">{t('inst.keepsGoing')}</span>}
                {running && (
                  <button className="btn small" data-nav onClick={() => ctx.go('library')} style={{ marginLeft: 'auto' }}>
                    {t('inst.backToLibrary')}
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="log">
            <div className="lh">
              <span className="label">{t('inst.log')}</span>
              <button className="btn small" data-nav style={{ marginLeft: 'auto', height: 28 }} onClick={() => setShowLog((v) => !v)}>
                {showLog ? t('inst.lastLines') : t('inst.showAll')}
              </button>
            </div>
            <pre ref={logRef}>{(showLog ? task?.log : task?.log.slice(-12))?.join('\n') ?? ''}</pre>
          </div>
        </section>
      </div>

      <Footer
        hints={[
          { act: 'confirm', text: t('hint.select') },
          { act: 'back', text: running ? t('inst.libraryKeepsGoing') : t('hint.back') },
          { act: 'x', text: t('inst.log') }
        ]}
      />

      {browse && (
        <FileBrowser
          kind={browse === 'iso' ? 'iso' : 'folder'}
          start={browse === 'iso' ? undefined : dir || undefined}
          onClose={() => setBrowse(null)}
          onPick={(p) => {
            const b = browse
            setBrowse(null)
            if (b === 'iso') void api.checkDisc(p).then(useDisc)
            else if (b === 'folder') void api.installDirFor(g.id, p).then(setDir)
            else void locateIn(p)
          }}
        />
      )}
    </div>
  )
}
