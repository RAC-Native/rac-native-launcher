// A game that closed with an error: what it said last, its log, this computer's description, and a GitHub issue
// filled with them (opened in the browser for the player to read and send).
import type { CrashInfo } from '@shared/types'
import { Modal } from './Modal'
import { api, type Ctx } from '../state'
import { useT } from '../prefs'

export function CrashDialog({ ctx, gameId, info, close }: { ctx: Ctx; gameId: string; info: CrashInfo; close: () => void }): React.JSX.Element {
  const t = useT()
  const g = ctx.games.find((x) => x.id === gameId)
  // (Windows' STATUS_DLL_NOT_FOUND: the program could not start, a DLL it needs is not beside it; #251)
  const missingDll = info.code === 0xc0000135 || info.code === -0x3ffffecb
  const repair = missingDll && g?.actions?.some((a) => a.key === 'repair')
  const how = info.signal ? t('crash.signal', { s: info.signal }) : t('crash.code', { n: String(info.code) })
  const run = (p: Promise<unknown>, done?: string): void => {
    p.then(() => done && ctx.toast(done, 'info')).catch((e: Error) => ctx.toast(e.message))
  }
  return (
    <Modal title={t('crash.title', { game: g?.title ?? gameId })} onBack={close} wide>
      <p className="modal-text">
        {t(missingDll ? 'crash.missingDll' : 'crash.text')} <span className="mono faint">({how})</span>
      </p>
      <pre className="crash-tail">{info.tail.slice(-14).join('\n') || t('crash.noOutput')}</pre>
      <div className="row" style={{ marginTop: 6 }}>
        {repair && (
          <button className="btn primary small-primary" data-nav data-autofocus onClick={() => {
              close()
              ctx.select(gameId)
              api.action(gameId, 'repair').then(() => ctx.go('install')).catch((e: Error) => ctx.toast(e.message))
            }}
          >
            {t('crash.repair')}
          </button>
        )}
        <button className={repair ? 'btn' : 'btn primary small-primary'} data-nav data-autofocus={!repair} onClick={() => {
            close()
            run(api.launch(gameId))
          }}
        >
          {t('crash.again')}
        </button>
        <button className="btn" data-nav onClick={() => run(api.openLog(gameId))}>
          {t('crash.openLog')}
        </button>
        <button className="btn" data-nav onClick={() => run(api.systemInfo(gameId).then((s) => api.copyText(`${s}\n\n${info.tail.slice(-40).join('\n')}`)), t('crash.copied'))}>
          {t('crash.copy')}
        </button>
        {g?.repo?.startsWith('https://github.com/') && (
          <button className="btn" data-nav onClick={() => run(api.report(gameId, info))}>
            {t('crash.report')}
          </button>
        )}
      </div>
      <p className="faint" style={{ fontSize: 13, margin: '4px 0 0' }}>{t('crash.reportNote')}</p>
    </Modal>
  )
}
