// A texture pack the launcher can install: whose it is, its page in the browser, the downloaded file, and its removal.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { OfferAction, OfferState, PackState, TexturePack } from '@shared/types'
import { api } from '../state'
import { useT } from '../prefs'
import { focusFirst } from '../nav'
import { FileBrowser } from './FileBrowser'
import { ask } from './Modal'
import { ActionRow } from './Option'

export function PackOffer({ game, pack, chosen, disabled, autofocus, ownBrowser, toast, changed }: {
  game: string
  pack: TexturePack
  chosen?: PackState
  disabled: boolean
  autofocus: boolean
  ownBrowser: () => boolean
  toast: (text: string) => void
  /** the game's choice of pack may be another now */
  changed: () => void
}): React.JSX.Element {
  const t = useT()
  const [offer, setOffer] = useState<OfferState>()
  const [error, setError] = useState<{ text: NonNullable<OfferState['error']>; stamp?: string }>()
  const [picking, setPicking] = useState(false)
  const acting = useRef(false)
  const busy = offer?.state === 'busy'
  const was = useRef(false)

  const read = useCallback(async () => {
    try {
      setOffer(await api.offer(game, pack.id, { kind: 'read' }))
    } catch {
      // (the page above says why packs cannot be read)
    }
  }, [game, pack.id])
  // the download ends in the browser, and an install goes on when the page is left: both are looked at again
  useEffect(() => {
    void read()
    const timer = setInterval(() => void read(), busy ? 400 : 2500)
    return () => clearInterval(timer)
  }, [read, busy])
  useEffect(() => {
    if (was.current && !busy && !acting.current) changed()
    was.current = busy
  }, [busy]) // eslint-disable-line react-hooks/exhaustive-deps

  async function act(action: OfferAction): Promise<void> {
    if (acting.current) return
    acting.current = true
    setError(undefined)
    if (action.kind === 'install') setOffer((o) => o && { ...o, state: 'busy', percent: 0 })
    try {
      const o = await api.offer(game, pack.id, action)
      setOffer(o)
      setError(o.error && { text: o.error, stamp: o.stamp })
    } catch (e) {
      toast((e as Error).message)
      await read()
    } finally {
      acting.current = false
      changed()
      requestAnimationFrame(() => focusFirst())
    }
  }

  async function install(): Promise<void> {
    if (offer?.found) return act({ kind: 'install', path: offer.found })
    if (ownBrowser()) return setPicking(true)
    try {
      const path = await api.pickFile('7z')
      if (path) await act({ kind: 'install', path })
    } catch (e) {
      toast((e as Error).message)
    }
  }

  async function remove(): Promise<void> {
    if ((await ask(t('hd.delete'), t('hd.deleteAsk', { name: pack.name, space }), [t('common.cancel'), t('hd.deleteYes')])) === 1) await act({ kind: 'remove' })
  }

  const space = `${(pack.unpacked / 1e9).toFixed(2)} GB`
  // (about the file there was: gone once another one is in its place)
  const failed = error && error.stamp === offer?.stamp ? error.text : undefined
  const installed = offer?.state === 'installed'
  const note = busy ? t('hd.busy', { percent: offer.percent ?? 0 })
    : installed ? `${chosen?.enabled && chosen.path === offer.folder ? t('hd.on') + ' ' : ''}${t('hd.installed', { folder: offer.folder ?? '' })}`
    : `${offer?.state === 'old' ? t('hd.old') + ' ' : ''}${t('hd.how', { file: pack.file })}`
  return (
    <>
      <div className="panel col" style={{ padding: '16px 20px', gap: 8, overflowWrap: 'anywhere', flexShrink: 0 }} aria-live="polite">
        <span className="label">{t('hd.title')}</span>
        <span><b>{pack.name}</b> {t('hd.by', { author: pack.author })}</span>
        <span className="muted">{t('hd.about', { region: pack.region, serial: pack.serial, size: `${Math.round(pack.bytes / 1e6)} MB`, space })}</span>
        {chosen?.installed && chosen.installed !== pack.serial && <span>{t('pack.region', { serial: pack.serial, disc: chosen.installed })}</span>}
        {failed ? <span role="alert">{t(`hd.${failed}`, { space })}</span> : <span>{note}</span>}
      </div>
      <ActionRow autofocus={autofocus} label={t('hd.page')} value={new URL(pack.page).hostname} onPress={() => window.open(pack.page, '_blank')} />
      {!installed && <ActionRow label={t('hd.install')} value={busy ? `${offer.percent ?? 0}%` : t(offer?.found ? 'hd.found' : 'hd.choose')} disabled={disabled || busy || !offer} onPress={() => void install()} />}
      {installed && chosen?.path !== offer.folder && <ActionRow label={t('hd.use')} disabled={disabled} onPress={() => void act({ kind: 'use' })} />}
      {installed && <ActionRow label={t('hd.delete')} value={space} disabled={disabled} onPress={() => void remove()} />}
      {picking && createPortal(<FileBrowser kind="7z" start={offer?.downloads} onClose={() => setPicking(false)} onPick={(path) => {
        setPicking(false)
        void act({ kind: 'install', path })
      }} />, document.body)}
    </>
  )
}
