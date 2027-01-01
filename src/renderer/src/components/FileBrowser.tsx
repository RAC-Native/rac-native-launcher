// A file browser a controller can drive (the system's dialogs cannot be, on the Steam Deck above all): the places to
// start from, the folders and the disc images, and a path typed with the on-screen keyboard.
import { useEffect, useState } from 'react'
import type { DirListing, Place } from '@shared/types'
import { Modal } from './Modal'
import { Keyboard } from './Keyboard'
import { focusFirst } from '../nav'
import { api } from '../state'
import { useT } from '../prefs'

export function FileBrowser({ kind, start, onPick, onClose }: { kind: 'iso' | 'folder' | 'zip' | '7z'; start?: string; onPick: (path: string) => void; onClose: () => void }): React.JSX.Element {
  const t = useT()
  const [list, setList] = useState<DirListing | null>(null)
  const [places, setPlaces] = useState<Place[]>([])
  const [typing, setTyping] = useState(false)

  // (a file to pick: a disc image or a .zip; else a folder)
  const file = kind !== 'folder'
  const go = (path: string | null): void => void api.listDir(path, kind).then(setList)
  useEffect(() => {
    go(start ?? null)
    void api.places().then(setPlaces)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (list) requestAnimationFrame(() => focusFirst())
  }, [list?.path]) // eslint-disable-line react-hooks/exhaustive-deps

  const size = (b?: number): string => (b ? `${(b / 2 ** 30).toFixed(2)} GB` : '')
  const placeName = (p: Place): string => (p.kind === 'home' ? t('fb.home') : p.kind === 'drive' ? p.name : t(`fb.${p.kind}`))

  if (typing) {
    return (
      <Modal title={kind === 'iso' ? t('fb.typeIso') : kind === '7z' ? t('fb.type7z') : kind === 'zip' ? t('fb.typeZip') : t('fb.typeFolder')} onBack={() => setTyping(false)} wide>
        <Keyboard
          initial={list?.path ?? ''}
          onDone={(v) => {
            setTyping(false)
            const p = v.trim()
            if (!p) return
            if (file && (kind === 'iso' ? /\.iso$/i : kind === '7z' ? /\.7z$/i : /\.zip$/i).test(p)) onPick(p)
            else go(p)
          }}
        />
      </Modal>
    )
  }

  return (
    <Modal title={kind === 'iso' ? t('fb.pickIso') : kind === '7z' ? t('fb.pick7z') : kind === 'zip' ? t('fb.pickZip') : t('fb.pickFolder')} onBack={onClose} wide>
      <div className="fb-places row">
        {places.map((p) => (
          <button key={p.path} className="btn small" data-nav onClick={() => go(p.path)}>
            {placeName(p)}
          </button>
        ))}
        <button className="btn small" data-nav onClick={() => setTyping(true)}>
          {t('fb.type')}
        </button>
      </div>
      <div className="fb-path mono">{list?.path ?? ''}</div>
      <div className="fb-list scroll" role="list">
        {list?.parent && (
          <button className="fb-item" data-nav onClick={() => go(list.parent!)}>
            <span className="fb-ico">↰</span>
            <span>{t('fb.up')}</span>
          </button>
        )}
        {kind === 'folder' && list && (
          <button className="fb-item pick" data-nav data-autofocus onClick={() => onPick(list.path)}>
            <span className="fb-ico">✓</span>
            <span>{t('fb.useThis')}</span>
          </button>
        )}
        {list?.entries.map((e) => (
          <button key={e.path} className={'fb-item' + (e.dir ? '' : ' file')} data-nav data-autofocus={!e.dir && file ? '' : undefined} onClick={() => (e.dir ? go(e.path) : onPick(e.path))}>
            <span className="fb-ico">{e.dir ? '▸' : '◉'}</span>
            <span className="fb-name">{e.name}</span>
            <span className="faint mono" style={{ marginLeft: 'auto', fontSize: 12 }}>
              {size(e.size)}
            </span>
          </button>
        ))}
        {list && !list.entries.length && !list.error && <div className="muted" style={{ padding: 12 }}>{kind === 'iso' ? t('fb.noIso') : kind === '7z' ? t('fb.no7z') : kind === 'zip' ? t('fb.noZip') : t('fb.empty')}</div>}
        {list?.error && <div className="msg bad">{t('fb.cannotOpen')}</div>}
      </div>
    </Modal>
  )
}
