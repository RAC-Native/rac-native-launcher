import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { PackAction, PackState } from '@shared/types'
import { api, type Ctx } from '../state'
import { useT } from '../prefs'
import { readsPacks } from '@shared/settings'
import { focusFirst } from '../nav'
import { FileBrowser } from './FileBrowser'
import { ActionRow } from './Option'
import { PackOffer } from './PackOffer'

export function PackRows({ ctx, ownBrowser, busy }: { ctx: Ctx; ownBrowser: () => boolean; busy: boolean }): React.JSX.Element {
  const t = useT()
  const id = ctx.selected
  const s = ctx.statuses[id]
  const supported = readsPacks(s?.knows ?? [])
  const [pack, setPack] = useState<PackState>()
  const [picking, setPicking] = useState<'zip' | 'folder'>()
  const [pending, setPending] = useState(false)
  const lock = useRef(false)
  const generation = useRef(0)
  const disabled = pending || busy || s?.running
  const message = (p: PackState): string => p.error ? t(`pack.${p.error}`, {
    game: ctx.games.find((g) => g.id === p.owner)?.fullTitle ?? p.serial ?? ''
  }) : ''
  const read = useCallback(async () => {
    if (!supported || lock.current) return
    const n = ++generation.current
    try {
      const current = await api.pack(id, { kind: 'read' })
      if (n === generation.current) setPack(current)
    } catch (e) {
      if (n !== generation.current) return
      ctx.toast((e as Error).message)
      setPack((p) => p ?? { enabled: false, installed: '' })
    }
  }, [supported, id, ctx.toast])
  useEffect(() => {
    void read()
    const refresh = (): void => { void read() }
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [read, s?.running, s?.iso])

  async function change(action: PackAction): Promise<void> {
    if (lock.current || disabled) return
    lock.current = true
    ++generation.current
    setPending(true)
    try {
      const result = await api.pack(id, action)
      if (result.error && action.kind !== 'disable') ctx.toast(message(result))
      else setPack(result)
    } catch (e) {
      ctx.toast((e as Error).message)
    } finally {
      lock.current = false
      setPending(false)
      requestAnimationFrame(() => focusFirst())
    }
  }

  async function pick(kind: 'zip' | 'folder'): Promise<void> {
    if (ownBrowser()) return setPicking(kind)
    try {
      const path = kind === 'zip' ? await api.pickFile('zip') : await api.pickFolder()
      if (path) await change({ kind: 'pick', path })
    } catch (e) {
      ctx.toast((e as Error).message)
    }
  }

  if (!supported) return <p className="muted">{t('pack.update')}</p>
  const offers = ctx.games.find((g) => g.id === id)?.texturePacks ?? []
  return (
    <>
      {offers.map((o, i) => (
        <PackOffer key={o.id} game={id} pack={o} chosen={pack} disabled={!!disabled} autofocus={!i} ownBrowser={ownBrowser} toast={ctx.toast} changed={() => void read()} />
      ))}
      {offers.length > 0 && <span className="label" style={{ marginTop: 14 }}>{t('hd.other')}</span>}
      <ActionRow autofocus={!offers.length} label={t('fb.pickFolder')} value={t('hint.choose')} disabled={disabled} onPress={() => void pick('folder')} />
      <ActionRow label={t('fb.pickZip')} value={t('hint.choose')} disabled={disabled} onPress={() => void pick('zip')} />
      <div className="panel col" style={{ padding: '16px 20px', gap: 8, overflowWrap: 'anywhere' }} aria-live="polite">
        <span className="label">{pack && !pending ? pack.serial ?? t('set.notChosen') : t('pack.reading')}</span>
        {pack?.path && <span className="mono">{pack.path}</span>}
        {pack?.error ? <span role="alert">{message(pack)}</span> :
          pack?.serial && pack.serial !== pack.installed && <span>{pack.installed ?
            t('pack.region', { serial: pack.serial, disc: pack.installed }) : t('pack.unknown', { serial: pack.serial })}</span>}
      </div>
      {pack?.path && (
        <>
          <ActionRow label={t('pack.active')} value={t(pack.enabled ? 'common.on' : 'common.off')}
            disabled={disabled || (!!pack.error && !pack.enabled)} onPress={() => void change({ kind: pack.enabled ? 'disable' : 'enable' })} />
          <ActionRow label={t('pack.remove')} disabled={disabled} onPress={() => void change({ kind: 'remove' })} />
        </>
      )}
      {/* (outside the page's scrolling list, which would cut it) */}
      {picking && createPortal(<FileBrowser kind={picking} onClose={() => setPicking(undefined)} onPick={(path) => {
        setPicking(undefined)
        void change({ kind: 'pick', path })
      }} />, document.body)}
    </>
  )
}
