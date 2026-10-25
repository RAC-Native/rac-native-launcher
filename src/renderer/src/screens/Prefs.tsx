// The launcher's own settings: language, full screen, what happens while a game runs, the controller's pictures and
// rumble, the sounds' volumes, the interface's size, Steam, the launcher's updates.
import { useEffect, useState } from 'react'
import type { LauncherUpdate, Prefs as P } from '@shared/types'
import { LANGS, type Key } from '@shared/i18n'
import { Footer } from '../components/Footer'
import { Glyph } from '../components/Glyph'
import { ActionRow, OptionRow } from '../components/Option'
import { focusFirst, usePad } from '../nav'
import { api, type Ctx } from '../state'
import { getEnv, setPref, usePrefs, useT } from '../prefs'
import { addToSteam } from '../steam'

type Page = 'general' | 'controls' | 'sound' | 'display' | 'about'
const PAGES: Page[] = ['general', 'controls', 'sound', 'display', 'about']

interface Opt<K extends keyof P = keyof P> {
  key: K
  label: Key
  help: Key
  values: P[K][]
  names: string[]
}

const VOLUMES = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
const SCALES = [0, 90, 100, 110, 125, 150]

export function Prefs({ ctx, update, setUpdate }: { ctx: Ctx; update: LauncherUpdate | null; setUpdate: (u: LauncherUpdate) => void }): React.JSX.Element {
  const t = useT()
  const p = usePrefs()
  const env = getEnv()
  const [page, setPage] = useState<Page>('general')
  const [focused, setFocused] = useState<{ title: string; help: string } | null>(null)
  const [checking, setChecking] = useState(false)


  const off = t('common.off')
  const on = t('common.on')
  const opts: Record<Page, Opt[]> = {
    general: [
      { key: 'lang', label: 'prefs.lang', help: 'prefs.langHelp', values: LANGS.map((l) => l.id), names: LANGS.map((l) => l.name) },
      { key: 'onLaunch', label: 'prefs.onLaunch', help: 'prefs.onLaunchHelp', values: ['minimize', 'keep', 'quit'], names: [t('prefs.minimize'), t('prefs.keep'), t('prefs.quitLauncher')] },
      { key: 'fullscreen', label: 'prefs.fullscreen', help: 'prefs.fullscreenHelp', values: [false, true], names: [off, on] },
      { key: 'backupsKept', label: 'prefs.backups', help: 'prefs.backupsHelp', values: [3, 5, 10, 20], names: ['3', '5', '10', '20'] }
    ],
    controls: [
      {
        key: 'glyphs',
        label: 'prefs.glyphs',
        help: 'prefs.glyphsHelp',
        values: ['auto', 'xbox', 'playstation', 'nintendo', 'deck'],
        names: [t('prefs.auto'), t('pad.xbox'), t('pad.playstation'), t('pad.nintendo'), t('pad.deck')]
      },
      { key: 'nintendoConfirmRight', label: 'prefs.nintendo', help: 'prefs.nintendoHelp', values: [true, false], names: [t('prefs.nintendoA'), t('prefs.nintendoB')] },
      { key: 'vibration', label: 'prefs.vibration', help: 'prefs.vibrationHelp', values: [false, true], names: [off, on] }
    ],
    sound: [
      { key: 'sounds', label: 'prefs.sounds', help: 'prefs.soundsHelp', values: [false, true], names: [off, on] },
      { key: 'sfxVolume', label: 'prefs.sfxVolume', help: 'prefs.sfxVolumeHelp', values: VOLUMES, names: VOLUMES.map((v) => `${v}%`) },
      { key: 'ambienceVolume', label: 'prefs.ambVolume', help: 'prefs.ambVolumeHelp', values: VOLUMES, names: VOLUMES.map((v) => `${v}%`) }
    ],
    display: [{ key: 'uiScale', label: 'prefs.scale', help: 'prefs.scaleHelp', values: SCALES, names: SCALES.map((v) => (v ? `${v}%` : t('prefs.auto'))) }],
    about: [{ key: 'checkLauncherUpdates', label: 'prefs.checkUpdates', help: 'prefs.checkUpdatesHelp', values: [false, true], names: [off, on] }]
  }

  // the help shows the first row's until the focus moves
  useEffect(() => {
    const o = opts[page][0]
    setFocused({ title: t(o.label), help: t(o.help) })
    focusFirst()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, p.lang])

  const indexOf = (o: Opt): number => Math.max(0, o.values.indexOf(p[o.key] as never))
  const change = (o: Opt, i: number): void => {
    const n = Math.min(Math.max(i, 0), o.values.length - 1)
    void setPref(o.key, o.values[n] as never)
  }

  const turn = (by: number): void => setPage(PAGES[(PAGES.indexOf(page) + by + PAGES.length) % PAGES.length])

  usePad((a) => {
    if (a === 'back') ctx.go('library')
    else if (a === 'l1') turn(-1)
    else if (a === 'r1') turn(1)
    else if (a === 'left' || a === 'right') {
      const o = opts[page].find((x) => t(x.label) === focused?.title)
      if (o) change(o, indexOf(o) + (a === 'left' ? -1 : 1))
    }
  })

  const check = async (): Promise<void> => {
    setChecking(true)
    try {
      setUpdate(await api.checkLauncherUpdate())
    } finally {
      setChecking(false)
    }
  }

  const info = (title: string, help: string) => () => setFocused({ title, help })

  return (
    <div className="screen">
      <header className="head">
        <div className="col" style={{ gap: 2 }}>
          <span className="label" style={{ color: 'var(--accent)' }}>
            {t('prefs.title')}
          </span>
          <span className="t">RAC Native Launcher</span>
        </div>
        <nav className="tabs" style={{ marginLeft: 'auto' }} aria-label={t('common.pages')}>
          <Glyph act="l1" />
          {PAGES.map((pg) => (
            <button key={pg} className={'tab' + (pg === page ? ' on' : '')} aria-pressed={pg === page} onClick={() => setPage(pg)}>
              {t(`prefs.page.${pg}` as Key)}
            </button>
          ))}
          <Glyph act="r1" />
        </nav>
      </header>

      <div className="body">
        <div className="col grow scroll" role="list">
          {opts[page].map((o, i) => (
            <OptionRow key={o.key} label={t(o.label)} values={o.names} index={indexOf(o)} onChange={(n) => change(o, n)} onFocus={info(t(o.label), t(o.help))} autofocus={i === 0} />
          ))}
          {page === 'display' && <ActionRow label={t('app.fullscreen')} value="F11" onPress={() => void api.toggleFullscreen()} onFocus={info(t('app.fullscreen'), t('prefs.fullscreenNowHelp'))} />}
          {page === 'general' && (
            <ActionRow label={t('steam.addLauncher')} onPress={() => void addToSteam(ctx, null)} onFocus={info(t('steam.addLauncher'), t('steam.addLauncherHelp'))} />
          )}
          {page === 'about' && (
            <>
              <ActionRow
                label={checking ? t('lib.checking') : t('prefs.checkNow')}
                value={update?.available ? t('lu.available', { v: update.latest ?? '' }) : update?.error ? update.error : update?.latest ? t('upd.upToDate') : ''}
                onPress={() => void check()}
                disabled={checking}
                onFocus={info(t('prefs.checkNow'), t('prefs.checkNowHelp'))}
              />
              {update?.available && (
                <ActionRow
                  label={update.canInstall ? (update.progress != null && !update.downloaded ? t('lu.downloading', { n: update.progress }) : t('lu.install')) : t('lu.open')}
                  onPress={() => void api.installLauncherUpdate().catch((e: Error) => ctx.toast(e.message))}
                  onFocus={info(t('lu.install'), update.canInstall ? t('lu.installHelp') : t('lu.openHelp'))}
                />
              )}
              <ActionRow
                label={t('prefs.sysinfo')}
                onPress={() => void api.systemInfo().then((s) => api.copyText(s)).then(() => ctx.toast(t('crash.copied'), 'info'))}
                onFocus={info(t('prefs.sysinfo'), t('prefs.sysinfoHelp'))}
              />
            </>
          )}
        </div>

        <aside className="col" style={{ width: 380, flexShrink: 0, gap: 16 }}>
          <div className="panel col" style={{ padding: 24, gap: 12 }}>
            <span className="label" style={{ color: 'var(--cyan)' }}>
              {t(`prefs.page.${page}` as Key)}
            </span>
            <span style={{ fontFamily: 'var(--display)', fontSize: 22, fontWeight: 500 }}>{focused?.title ?? ''}</span>
            <span className="muted" style={{ lineHeight: 1.5 }}>
              {focused?.help ?? ''}
            </span>
          </div>
          <div className="panel col" style={{ padding: '18px 24px', gap: 6 }}>
            <span className="faint" style={{ fontSize: 13 }}>
              {t('prefs.version', { v: env.version })}
              {env.packaged ? '' : ` · ${t('prefs.fromSources')}`}
              {env.steamDeck ? ' · Steam Deck' : ''}
            </span>
          </div>
        </aside>
      </div>

      <Footer
        hints={[
          { act: 'updown', text: t('hint.choose') },
          { act: 'leftright', text: t('hint.change') },
          { act: 'shoulders', text: t('hint.page') },
          { act: 'back', text: t('hint.back') }
        ]}
      />
    </div>
  )
}
