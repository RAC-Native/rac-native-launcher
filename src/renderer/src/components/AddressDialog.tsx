// A console's address and port on the network, asked for: two fields typed in (Enter confirms), or one with the on-screen keyboard
// for a controller (address:port).
import { useState } from 'react'
import { isAddress, joinAddress, splitAddress } from '@shared/settings'
import { Keyboard } from './Keyboard'
import { Modal } from './Modal'
import { useT } from '../prefs'

/** The usual port of a console's FTP server. */
const PORT = '2121'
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
  const [host, setHost] = useState(() => splitAddress(last()).host)
  const [port, setPort] = useState(() => splitAddress(last()).port || PORT)
  const done = (address: string): void => {
    try {
      if (isAddress(address)) localStorage.setItem(KEY, address)
    } catch { /* asked again the next time */ }
    onDone(address)
  }
  const confirm = (): void => done(joinAddress(host, port))
  if (withKeys) {
    return (
      <Modal title={t('act.address')} onBack={onClose} wide>
        <p className="modal-text">{t('act.addressHelp')}</p>
        <Keyboard initial={last()} label={t('act.address')} onDone={(v) => done(v.trim())} />
      </Modal>
    )
  }
  const field = (label: string, value: string, set: (v: string) => void, first: boolean): React.JSX.Element => (
    <label className="col" style={{ gap: 6, ...(first ? { flex: 1 } : { width: 120 }) }}>
      <span className="muted" style={{ fontSize: 13 }}>{label}</span>
      <input
        className="osk-field mono"
        style={{ width: '100%', boxSizing: 'border-box' }}
        data-nav
        {...(first ? { 'data-autofocus': '', placeholder: '192.168.1.20' } : { inputMode: 'numeric', maxLength: 5, placeholder: PORT })}
        value={value}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') confirm()
        }}
        spellCheck={false}
      />
    </label>
  )
  return (
    <Modal title={t('act.address')} onBack={onClose} onConfirm={confirm} wide>
      <p className="modal-text">{t('act.hostHelp')}</p>
      <div className="row" style={{ alignItems: 'flex-end', gap: 12, marginBottom: 12 }}>
        {field(t('act.host'), host, setHost, true)}
        {field(t('act.port'), port, (v) => setPort(v.replace(/\D/g, '')), false)}
      </div>
    </Modal>
  )
}
