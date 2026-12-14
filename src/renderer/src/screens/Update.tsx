import { useEffect, useRef, useState } from 'react'
import { Footer } from '../components/Footer'
import { focusFirst, usePad } from '../nav'
import { api, duration, type Ctx } from '../state'
import { useT } from '../prefs'

export function Update({ ctx }: { ctx: Ctx }): React.JSX.Element {
  const t = useT()
  const g = ctx.games.find((x) => x.id === ctx.selected)!
  const s = ctx.statuses[g.id]
  const u = ctx.updates[g.id]
  const task = ctx.tasks[g.id]
  const running = !!task && !task.done && task.kind === 'update'
  const [checking, setChecking] = useState(false)
  const [now, setNow] = useState(Date.now())
  const logRef = useRef<HTMLPreElement>(null)

  useEffect(() => focusFirst(), [running, !!task?.done])
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [task?.log.length])
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [running])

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

  const upToDate = !!u && !u.available && !u.error
  const onlyRebuild = !!u && !u.switchTo && u.commits.length === 0 && u.rebuildDue.length > 0
  const title = running
    ? (task?.step?.message ?? t('st.updating'))
    : task?.done && task.kind === 'update'
      ? task.done.message
      : upToDate
        ? t('upd.upToDate')
        : onlyRebuild
          ? t('up.rebuild')
          : t('up.ready')

  const recheckButton = (): React.JSX.Element => (
    <button className={'btn' + (upToDate && !running ? ' primary' : '')} data-nav data-autofocus={(upToDate && !running) || undefined} onClick={() => void recheck()} disabled={checking || running}>
                  {checking ? t('lib.checking') : t('up.again')}
                </button>
  )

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
            {u?.available ? (onlyRebuild ? t('up.rebuild') : t('st.updateReady')) : t('lib.update')}
          </span>
          <span className="t">{g.fullTitle}</span>
        </div>
        <span className="chip" style={{ marginLeft: 'auto', height: 32 }}>
          {u?.version ?? u?.head ?? t('up.noGit')}{' '}
          {u?.commits.length ? `→ ${u.target ?? u.commits[0].hash} · ${t('up.changes', { n: u.commits.length })}` : ''}
        </span>
      </header>

      <div className="body">
        <section className="col grow scroll" aria-label={t('up.whatChanges')}>
          <span className="label">{t('up.whatChanges')}</span>
          {!u && <div className="msg muted">{t('lib.checking')}</div>}
          {u?.error && <div className="msg bad">{u.error}</div>}
          {upToDate && <div className="msg good">{t('up.nothingNew')}</div>}
          {u?.switchTo && <div className="msg">{t('up.switch', { to: u.switchTo })}</div>}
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
              {title}
            </span>
            {running && (
              <div className={'bar' + (task?.percent == null ? ' indeterminate' : '')}>
                <div style={{ width: `${task?.percent ?? 0}%` }} />
              </div>
            )}
            {running && task && (
              <span className="faint mono" style={{ fontSize: 13 }}>
                {t('inst.elapsed', { t: duration(t, now - task.started) })}
              </span>
            )}
            <span className="muted up-how" style={{ fontSize: 14 }}>
              {t('up.how')}
            </span>
            <div className="row">
              {upToDate && !running && recheckButton()}
              {!running && (
                <button className={'btn' + (upToDate ? ' small' : ' primary')} data-nav data-autofocus={!upToDate || undefined} disabled={!s?.hasSources || s?.running} onClick={() => void start()}>
                  {t('up.now')}
                </button>
              )}
              {running && (
                <button className="btn" data-nav data-autofocus onClick={() => void api.cancel(g.id)}>
                  {t('common.cancel')}
                </button>
              )}
              {!(upToDate && !running) && recheckButton()}
            </div>
            {s?.running && <span className="faint">{t('up.closeGame')}</span>}
          </div>
          <div className="panel" style={{ padding: '16px 20px', fontSize: 14, color: 'var(--muted)', lineHeight: 1.5 }}>
            {t('up.kept')}
          </div>
          {task && task.kind === 'update' && (
            <div className="log" style={{ minHeight: 160 }}>
              <div className="lh">
                <span className="label">{t('inst.log')}</span>
              </div>
              <pre ref={logRef}>{task.log.slice(-200).join('\n')}</pre>
            </div>
          )}
        </aside>
      </div>

      <Footer
        hints={[
          { act: 'confirm', text: t('hint.select') },
          { act: 'back', text: t('hint.back') }
        ]}
      />
    </div>
  )
}
