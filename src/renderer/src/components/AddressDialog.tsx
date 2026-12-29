// A console's address on the network, asked for: a field typed in (Enter confirms), or the on-screen keyboard for a controller.
import { useState } from 'react'
import { isAddress } from '@shared/settings'
import { Keyboard } from './Keyboard'
import { Modal } from './Modal'
import { useT } from '../prefs'

/** The address last used: the same console for every game. */
const KEY = 'console-address'
const last = (): string => {
  try {
    return localStorage.getItem(KEY) ?? ''
  } catch {
    return ''
  }
}

/** `keys`: with the on-screen keyboard. */
export function AddressDialog({ keys, onDone, onClose }: { keys: boolean; onDone: (address: string) => void; onClose: () => void }): React.JSX.Element {
  const t = useT()
  const [withKeys] = useState(keys)
  const [value, setValue] = useState(last)
  const done = (v: string): void => {
    const address = v.trim()
    try {
      if (isAddress(address)) localStorage.setItem(KEY, address)
    } catch { /* asked again the next time */ }
    onDone(address)
  }
  return (
    <Modal title={t('act.address')} onBack={onClose} onConfirm={withKeys ? undefined : () => done(value)} wide>
      <p className="modal-text">{t('act.addressHelp')}</p>
      {withKeys ? (
        <Keyboard initial={value} label={t('act.address')} onDone={done} />
      ) : (
        <div className="osk">
          <input
            className="osk-field mono"
            data-nav
            data-autofocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') done(value)
            }}
            spellCheck={false}
            aria-label={t('act.address')}
          />
        </div>
      )}
    </Modal>
  )
}
