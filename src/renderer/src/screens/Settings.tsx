import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Backup, SettingDef } from '@shared/types'
import { Footer } from '../components/Footer'
import { Glyph } from '../components/Glyph'
import { ActionRow, OptionRow } from '../components/Option'
import { ask } from '../components/Modal'
import { focusFirst, usePad } from '../nav'
import { api, type Ctx } from '../state'
import { gt, usePrefs, useT } from '../prefs'
import { addToSteam } from '../steam'

const FOLDERS = '\u0000folders'
const BACKUPS = '\u0000backups'

export function Settings({ ctx }: { ctx: Ctx }): React.JSX.Element {
  const t = useT()
  const lang = usePrefs().lang
  const g = ctx.games.find((x) => x.id === ctx.selected)!
  const s = ctx.statuses[g.id]
  const defs = useMemo(() => g.settings ?? [], [g])
  const pages = useMemo(() => [...new Set(defs.map((d) => d.page)), FOLDERS, BACKUPS], [defs])
  const [page, setPage] = useState(pages[0])
  const [values, setValues] = useState<Record<string, string>>({})
  const [focused, setFocused] = useState<{ title: string; help: string } | null>(null)
  const [focusedKey, setFocusedKey] = useState<string | null>(null)
  const [backups, setBackups] = useState<Backup[] | null>(null)
  const [working, setWorking] = useState(false)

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
    const d = defs.find((x) => x.page === page)
    if (page === FOLDERS) setFocused({ title: t('set.folders'), help: t('set.foldersHelp') })
    else if (page === BACKUPS) setFocused({ title: t('set.backups'), help: t('bk.help') })
    else if (d) {
      setFocused({ title: gt(g, d.label), help: gt(g, d.help) })
      setFocusedKey(d.key)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, lang])

  const pageName = (p: string): string => (p === FOLDERS ? t('set.folders') : p === BACKUPS ? t('set.backups') : gt(g, p))

  const index = (d: SettingDef): number => {
    const raw = values[d.key]
    const n = raw === undefined ? d.default : parseInt(raw, 10) - (d.first ?? 0)
    return Number.isFinite(n) ? Math.min(Math.max(n, 0), d.values.length - 1) : d.default
  }

  const change = (d: SettingDef, to: number): void => {
    const i = index(d)
    const n = Math.min(Math.max(to, 0), d.values.length - 1)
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

  const isOptions = page !== FOLDERS && page !== BACKUPS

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
    else if (a === 'x' && isOptions) reset()
    else if (a === 'x' && page === BACKUPS && !working) void backupNow()
    else if (a === 'left' || a === 'right') {
      const d = defs.find((x) => x.key === focusedKey)
      if (d) change(d, index(d) + (a === 'left' ? -1 : 1))
    }
  })

  const open = (what: 'game' | 'saves' | 'settings'): void => {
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
          <span className="t">{g.fullTitle}</span>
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
        <div className="col grow scroll" role="list">
          {isOptions &&
            shown.map((d, i) => (
              <OptionRow
                key={d.key}
                label={gt(g, d.label)}
                values={d.values.map((v) => gt(g, v))}
                index={index(d)}
                onChange={(n) => change(d, n)}
                onFocus={() => {
                  setFocused({ title: gt(g, d.label), help: gt(g, d.help) })
                  setFocusedKey(d.key)
                }}
                autofocus={i === 0}
              />
            ))}
          {page === FOLDERS && (
            <>
              <ActionRow label={t('lib.gameFolder')} value={s?.dir ?? t('set.notInstalled')} mono onPress={() => open('game')} disabled={!s?.dir} autofocus onFocus={info(t('set.folders'), t('set.foldersHelp'))} />
              <ActionRow label={t('set.memoryCard')} value={t('common.open')} onPress={() => open('saves')} onFocus={info(t('set.folders'), t('set.foldersHelp'))} />
              {g.project && <ActionRow label={t('set.settingsFolder')} value={t('common.open')} onPress={() => open('settings')} onFocus={info(t('set.folders'), t('set.foldersHelp'))} />}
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
            <span className="label" style={{ color: 'var(--cyan)' }}>
              {pageName(page)}
            </span>
            <span style={{ fontFamily: 'var(--display)', fontSize: 22, fontWeight: 500 }}>{focused?.title ?? ''}</span>
            <span className="muted" style={{ lineHeight: 1.5 }}>
              {focused?.help ?? ''}
            </span>
          </div>
          {isOptions && defs.length > 0 && (
            <div className="panel col" style={{ padding: '18px 24px', gap: 6 }}>
              <span className="faint" style={{ fontSize: 13 }}>
                {t('set.savedTo')}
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
          ...(isOptions ? [{ act: 'leftright' as const, text: t('hint.change') }] : []),
          { act: 'shoulders', text: t('hint.page') },
          { act: 'back', text: t('hint.back') },
          ...(isOptions && defs.length ? [{ act: 'x' as const, text: t('set.restorePage') }] : []),
          ...(page === BACKUPS ? [{ act: 'x' as const, text: t('bk.now') }] : [])
        ]}
      />
    </div>
  )
}
