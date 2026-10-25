// The Start button's menu: the launcher's settings, full screen, the sounds, Steam, quit.
import { Modal } from './Modal'
import { api, type Ctx, type Screen } from '../state'
import { setPref, usePrefs, useT } from '../prefs'
import { addToSteam } from '../steam'

export function QuickMenu({ ctx, screen, close }: { ctx: Ctx; screen: Screen; close: () => void }): React.JSX.Element {
  const t = useT()
  const p = usePrefs()
  const item = (label: string, run: () => void, auto = false): React.JSX.Element => (
    <button className="menu-item" data-nav data-autofocus={auto ? '' : undefined} onClick={run}>
      {label}
    </button>
  )
  return (
    <Modal title={t('menu.title')} onBack={close} onAction={(a) => a === 'start' && close()}>
      <div className="col" style={{ gap: 8 }}>
        {item(t('menu.resume'), close, true)}
        {screen !== 'library' && item(t('menu.library'), () => ctx.go('library'))}
        {item(t('prefs.title'), () => ctx.go('prefs'))}
        {item(t('app.fullscreen'), () => {
          void api.toggleFullscreen()
          close()
        })}
        {item(p.sounds ? t('app.soundsOff') : t('app.soundsOn'), () => void setPref('sounds', !p.sounds))}
        {item(t('steam.addLauncher'), () => {
          close()
          void addToSteam(ctx, null)
        })}
        {item(t('menu.quit'), () => void api.quit())}
      </div>
    </Modal>
  )
}
