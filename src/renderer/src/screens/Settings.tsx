import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ActionDef, Backup, SettingDef } from '@shared/types'
import { grouped, isAddress, knownAction, knownActions, knownSettings, readsPacks, settingIndex, settingText } from '@shared/settings'
import { FileBrowser } from '../components/FileBrowser'
import { Footer } from '../components/Footer'
import { Glyph } from '../components/Glyph'
import { ActionRow, OptionRow } from '../components/Option'
import { AddressDialog } from '../components/AddressDialog'
import { ask } from '../components/Modal'
import { focusFirst, usePad } from '../nav'
import { api, type Ctx } from '../state'
import { inputState } from '../input'
import { getEnv, gt, usePrefs, useT } from '../prefs'
import { addToSteam } from '../steam'

import { PackRows } from '../components/PackRows'

const PACKS = '\u0000packs'
const FOLDERS = '\u0000folders'
const BACKUPS = '\u0000backups'

/** A controller (or the Deck) picks files with the launcher's own browser; a mouse with the system's dialog. */
const ownBrowser = (): boolean => inputState().mode === 'pad' || getEnv().steamDeck

export function Settings({ ctx }: { ctx: Ctx }): React.JSX.Element {
  const t = useT()
  const lang = usePrefs().lang
  const g = ctx.games.find((x) => x.id === ctx.selected)!
  const s = ctx.statuses[g.id]
  const knows = s?.knows?.join('\n') ?? ''
  const defs = useMemo(() => knownSettings(g.settings ?? [], knows.split('\n')), [g, knows])
  // (an action the installed version does not know: why, and the folder it is about)
  const off = (a: ActionDef): boolean => !knownAction(a, knows.split('\n'))
  const about = (a: ActionDef): string => (off(a) ? `${gt(g, a.missing ?? a.help)}\n\n${t('lib.gameFolder')}: ${s?.dir ?? t('set.notInstalled')}` : gt(g, a.help))
  const acts = useMemo(() => knownActions(g.actions ?? [], knows.split('\n')), [g, knows])
  const pages = useMemo(() => [...new Set([...defs.map((d) => d.page), ...acts.map((a) => a.page)]), ...(s?.built && readsPacks(knows.split('\n')) ? [PACKS] : []), FOLDERS, BACKUPS], [defs, acts, s?.built, knows])
  const [page, setPage] = useState(pages[0])
  const [values, setValues] = useState<Record<string, string>>({})
  const [focused, setFocused] = useState<{ title: string; help: string } | null>(null)
  const [focusedKey, setFocusedKey] = useState<string | null>(null)
  const [backups, setBackups] = useState<Backup[] | null>(null)
  const [working, setWorking] = useState(false)
  const [picking, setPicking] = useState<ActionDef | null>(null)

  useEffect(() => {
    if (defs.length) void api.readSettings(g.id).then(setValues).catch(() => setValues({}))
  }, [g.id, defs.length])
  const loadBackups = useCallback(() => void api.backups(g.id).then(setBackups).catch(() => setBackups([])), [g.id])
  useEffect(() => {
    if (page === BACKUPS) loadBackups()
  }, [page, loadBackups])
  useEffect(() => focusFirst(), [page, backups === null])
  // the help shows the first row's until the focus moves
  useEffect(() => {
    const first = grouped(defs.filter((x) => x.page === page), acts.filter((x) => x.page === page))[0]
    const d = first?.defs[0]
    const a = first?.acts[0]
    if (page === PACKS) {
      setFocusedKey(null)
      setFocused({ title: t('pack.title'), help: t('pack.help') })
    } else if (page === FOLDERS) setFocused({ title: t('set.folders'), help: t('set.foldersHelp') })
    else if (page === BACKUPS) setFocused({ title: t('set.backups'), help: t('bk.help') })
    else if (d) {
      setFocused({ title: gt(g, d.label), help: gt(g, d.help) })
      setFocusedKey(d.key)
    } else if (a) {
      setFocused({ title: gt(g, a.label), help: about(a) })
      setFocusedKey(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, lang, knows, s?.dir])

  const pageName = (p: string): string => (p === PACKS ? t('pack.tab') : p === FOLDERS ? t('set.folders') : p === BACKUPS ? t('set.backups') : gt(g, p))

  const index = (d: SettingDef): number => settingIndex(d, values[d.key])

  const change = (d: SettingDef, to: number): void => {
    const i = index(d)
    const n = Math.min(Math.max(to, 0), d.values.length - 1)
    // (a setting never chosen shows its default: choosing the default itself still stores it)
    if (n === i && values[d.key] !== undefined) return
    const v = settingText(d, n)
    setValues((old) => ({ ...old, [d.key]: v }))
    api.writeSettings(g.id, { [d.key]: v }).catch((e: Error) => ctx.toast(e.message))
  }

  const reset = (): void => {
    const all: Record<string, string> = {}
    for (const d of defs.filter((x) => x.page === page)) all[d.key] = settingText(d, d.default)
    setValues((old) => ({ ...old, ...all }))
    api.writeSettings(g.id, all).catch((e: Error) => ctx.toast(e.message))
  }

  const turn = (by: number): void => {
    const i = pages.indexOf(page)
    setPage(pages[(i + by + pages.length) % pages.length])
  }

  const isOptions = page !== PACKS && page !== FOLDERS && page !== BACKUPS
  const busy = !!ctx.tasks[g.id] && !ctx.tasks[g.id]?.done

  // an action: asked first when it says so, its file chosen, then run (a setup run shows on the Install screen)
  const runAction = async (a: ActionDef, picked?: string): Promise<void> => {
    try {
      const message = await api.action(g.id, a.key, picked)
      await ctx.refresh(g.id)
      if (message) ctx.toast(message, 'info')
      else ctx.go('install')
    } catch (e) {
      ctx.toast((e as Error).message)
    }
  }
  const startAction = async (a: ActionDef): Promise<void> => {
    if (a.confirm && (await ask(gt(g, a.label), gt(g, a.help), [t('act.continue'), t('common.cancel')])) !== 0) return
    if (!a.pick) return runAction(a)
    if (ownBrowser() || a.pick === 'address') return setPicking(a)
    const p = a.pick === 'folder' ? await api.pickFolder() : await api.pickFile(a.pick)
    if (p) await runAction(a, p)
  }

  const backupNow = async (): Promise<void> => {
    setWorking(true)
    try {
      const b = await api.backup(g.id)
      ctx.toast(b ? t('bk.made', { n: b.files }) : t('bk.empty'), b ? 'info' : 'error')
      loadBackups()
    } catch (e) {
      ctx.toast((e as Error).message)
    } finally {
      setWorking(false)
    }
  }

  usePad((a) => {
    if (a === 'back') ctx.go('library')
    else if (a === 'l1') turn(-1)
    else if (a === 'r1') turn(1)
    else if (a === 'x' && isOptions && shown.length) reset()
    else if (a === 'x' && page === BACKUPS && !working) void backupNow()
    else if (a === 'left' || a === 'right') {
      const d = defs.find((x) => x.key === focusedKey)
      if (d) change(d, index(d) + (a === 'left' ? -1 : 1))
    }
  })

  const open = (what: 'game' | 'saves' | 'settings' | 'logs'): void => {
    api.open(g.id, what).catch((e: Error) => ctx.toast(e.message))
  }

  const restore = async (b: Backup): Promise<void> => {
    const when = new Date(b.date).toLocaleString(lang)
    const i = await ask(t('bk.restoreTitle'), t('bk.restoreText', { when }), [t('bk.restore'), t('common.cancel')])
    if (i !== 0) return
    setWorking(true)
    try {
      await api.restore(g.id, b.id)
      ctx.toast(t('bk.restored', { when }), 'info')
      loadBackups()
    } catch (e) {
      ctx.toast((e as Error).message)
    } finally {
      setWorking(false)
    }
  }

  const size = (bytes: number): string => (bytes < 1 << 20 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 2 ** 20).toFixed(1)} MB`)

  const shown = defs.filter((d) => d.page === page)
  const groups = grouped(shown, acts.filter((a) => a.page === page))
  const pos = focusedKey ? shown.findIndex((d) => d.key === focusedKey) + 1 : 0
  // (a long page fades out where it goes on, so the cut row reads as "more below")
  const listRef = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState({ up: false, down: false })
  const measure = useCallback(() => {
    const el = listRef.current
    if (el) setMore({ up: el.scrollTop > 4, down: el.scrollTop + el.clientHeight < el.scrollHeight - 4 })
  }, [])
  useEffect(() => {
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure, page, shown.length, backups?.length])

  const info = (title: string, help: string) => () => {
    setFocused({ title, help })
    setFocusedKey(null)
  }

  return (
    <div className="screen">
      <header className="head">
        <div className="col" style={{ gap: 2 }}>
          <span className="label" style={{ color: g.accent }}>
            {t('lib.settings')}
          </span>
          <span className="t">{g.title}</span>
        </div>
        <nav className="tabs" style={{ marginLeft: 'auto' }} aria-label={t('common.pages')}>
          <Glyph act="l1" />
          {pages.map((p) => (
            <button key={p} className={'tab' + (p === page ? ' on' : '')} aria-pressed={p === page} onClick={() => setPage(p)}>
              {pageName(p)}
            </button>
          ))}
          <Glyph act="r1" />
        </nav>
      </header>

      <div className="body">
        <div ref={listRef} onScroll={measure} className={'col grow scroll' + (more.up ? ' more-up' : '') + (more.down ? ' more-down' : '')} role="list">
          {isOptions &&
            groups.map((h, n) => (
              <Fragment key={h.group}>
                {h.group && (
                  <span className="label" role="heading" aria-level={2} style={{ color: 'var(--cyan)', padding: n ? '18px 4px 2px' : '0 4px 2px' }}>
                    {gt(g, h.group)}
                  </span>
                )}
                {h.defs.map((d, i) => (
                  <OptionRow
                    key={d.key}
                    label={gt(g, d.label)}
                    values={d.values.map((v) => gt(g, v))}
                    index={index(d)}
                    onChange={(v) => change(d, v)}
                    onFocus={() => {
                      setFocused({ title: gt(g, d.label), help: gt(g, d.help) })
                      setFocusedKey(d.key)
                    }}
                    autofocus={n === 0 && i === 0}
                  />
                ))}
                {h.acts.map((a, i) => (
                  <ActionRow
                    key={a.key}
                    label={gt(g, a.label)}
                    value={gt(g, a.button ?? t('act.run'))}
                    onPress={() => void startAction(a)}
                    disabled={!s?.hasSources || busy || !!s?.running || off(a)}
                    autofocus={n === 0 && i === 0 && !h.defs.length}
                    onFocus={info(gt(g, a.label), about(a))}
                  />
                ))}
              </Fragment>
            ))}
          {page === PACKS && <PackRows key={g.id} ctx={ctx} ownBrowser={ownBrowser} busy={busy} />}
          {page === FOLDERS && (
            <>
              <ActionRow label={t('lib.gameFolder')} value={s?.dir ?? t('set.notInstalled')} mono onPress={() => open('game')} disabled={!s?.dir} autofocus onFocus={info(t('set.folders'), t('set.foldersHelp'))} />
              <ActionRow label={t('set.memoryCard')} value={t('common.open')} onPress={() => open('saves')} onFocus={info(t('set.folders'), t('set.foldersHelp'))} />
              {g.project && <ActionRow label={t('set.settingsFolder')} value={t('common.open')} onPress={() => open('settings')} onFocus={info(t('set.folders'), t('set.foldersHelp'))} />}
              {g.logs && <ActionRow label={t('set.logs')} value={t('common.open')} onPress={() => open('logs')} disabled={!s?.dir} onFocus={info(t('set.folders'), t('set.foldersHelp'))} />}
              <ActionRow label={t('set.disc')} value={s?.iso ?? t('set.notChosen')} mono onPress={() => ctx.go('install')} onFocus={info(t('set.folders'), t('set.foldersHelp'))} />
              <ActionRow label={t('steam.add')} onPress={() => void addToSteam(ctx, g.id)} disabled={!s?.built} onFocus={info(t('steam.add'), t('steam.addHelp'))} />
            </>
          )}
          {page === BACKUPS && (
            <>
              <ActionRow label={working ? t('bk.working') : t('bk.now')} onPress={() => void backupNow()} disabled={working} autofocus onFocus={info(t('set.backups'), t('bk.help'))} />
              {backups?.length === 0 && <div className="msg muted">{t('bk.none')}</div>}
              {backups?.map((b) => (
                <ActionRow
                  key={b.id}
                  label={new Date(b.date).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })}
                  value={`${t(`bk.reason.${b.reason}`)} · ${t('bk.files', { n: b.files })} · ${size(b.bytes)}`}
                  onPress={() => void restore(b)}
                  disabled={working || !!s?.running}
                  onFocus={info(t('bk.restore'), t('bk.restoreHelp'))}
                />
              ))}
            </>
          )}
        </div>

        <aside className="col" style={{ width: 380, flexShrink: 0, gap: 16 }}>
          <div className="panel col" style={{ padding: 24, gap: 12 }}>
            <span className="label row" style={{ color: 'var(--cyan)' }}>
              {pageName(page)}
              {isOptions && pos > 0 && shown.length > 5 && (
                <span className="faint" style={{ marginLeft: 'auto' }}>
                  {t('set.position', { n: pos, total: shown.length })}
                </span>
              )}
            </span>
            <span style={{ fontFamily: 'var(--display)', fontSize: 22, fontWeight: 500 }}>{focused?.title ?? ''}</span>
            <span className="muted" style={{ lineHeight: 1.5, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
              {focused?.help ?? ''}
            </span>
          </div>
          {isOptions && shown.length > 0 && (
            <div className="panel col" style={{ padding: '18px 24px', gap: 6 }}>
              <span className="faint" style={{ fontSize: 13 }}>
                {shown.every((d) => d.file === 'launcher') ? t('set.launcherKept') : shown.some((d) => d.file === 'launcher') ? t('set.mixedKept') : t('set.savedTo')}
              </span>
            </div>
          )}
          {!defs.length && page === FOLDERS && (
            <div className="panel col" style={{ padding: '18px 24px' }}>
              <span className="faint" style={{ fontSize: 13 }}>
                {t('set.ownMenu')}
              </span>
            </div>
          )}
        </aside>
      </div>

      <Footer
        hints={[
          { act: 'updown', text: t('hint.choose') },
          ...(isOptions && shown.length ? [{ act: 'leftright' as const, text: t('hint.change') }] : []),
          { act: 'shoulders', text: t('hint.page') },
          { act: 'back', text: t('hint.back') },
          ...(isOptions && shown.length ? [{ act: 'x' as const, text: t('set.restorePage') }] : []),
          ...(page === BACKUPS ? [{ act: 'x' as const, text: t('bk.now') }] : [])
        ]}
      />
      {picking?.pick === 'address' && (
        <AddressDialog
          keys={ownBrowser()}
          onClose={() => setPicking(null)}
          onDone={(address) => {
            const a = picking
            if (!isAddress(address)) return ctx.toast(t('err.badAddress', { address }))
            setPicking(null)
            void runAction(a, address)
          }}
        />
      )}
      {picking?.pick && picking.pick !== 'address' && (
        <FileBrowser
          kind={picking.pick}
          onClose={() => setPicking(null)}
          onPick={(p) => {
            const a = picking
            setPicking(null)
            void runAction(a, p)
          }}
        />
      )}
    </div>
  )
}
