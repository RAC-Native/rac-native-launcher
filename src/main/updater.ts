// The launcher's own updates, from the GitHub releases. Windows (NSIS) and the AppImage check, download and install
// them with electron-builder's latest*.yml; elsewhere (the macOS app is not signed) the latest release's tag is read
// from the GitHub API, and the release page opens.
import { app, net, shell } from 'electron'
import electronUpdater from 'electron-updater'
import type { LauncherUpdate } from '@shared/types'
import { newer } from '@shared/version'
import { tr } from './lang'

const RELEASES = 'https://github.com/RAC-Native/rac-native-launcher/releases/latest'
const LATEST_API = 'https://api.github.com/repos/RAC-Native/rac-native-launcher/releases/latest'
const { autoUpdater } = electronUpdater

let state: LauncherUpdate = { current: app.getVersion(), available: false, canInstall: false }
let emit: (u: LauncherUpdate) => void = () => {}
let wired = false

function canInstall(): boolean {
  return app.isPackaged && (process.platform === 'win32' || (process.platform === 'linux' && !!process.env.APPIMAGE))
}

function set(p: Partial<LauncherUpdate>): LauncherUpdate {
  state = { ...state, ...p }
  emit(state)
  return state
}

export function onUpdate(fn: (u: LauncherUpdate) => void): void {
  emit = fn
}

function wire(): void {
  if (wired) return
  wired = true
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.logger = null
  autoUpdater.on('download-progress', (p) => set({ progress: Math.round(p.percent) }))
  autoUpdater.on('update-downloaded', () => set({ downloaded: true, progress: 100 }))
  autoUpdater.on('error', (e) => set({ error: e?.message ?? String(e) }))
}

export async function check(): Promise<LauncherUpdate> {
  if (!app.isPackaged) return set({ error: tr('upd.dev'), available: false })
  try {
    let latest: string | undefined
    if (canInstall()) {
      wire()
      latest = (await autoUpdater.checkForUpdates())?.updateInfo.version
    } else {
      const r = await net.fetch(LATEST_API, { headers: { Accept: 'application/vnd.github+json' } })
      if (!r.ok) throw new Error(`GitHub ${r.status}`)
      latest = String(((await r.json()) as { tag_name?: string }).tag_name ?? '').replace(/^v/, '') || undefined
    }
    return set({ latest, available: !!latest && newer(latest, state.current), url: RELEASES, canInstall: canInstall(), error: undefined })
  } catch (e) {
    return set({ error: tr('upd.unreachable', { error: (e as Error).message.split('\n')[0] }), available: false })
  }
}

/** Downloads the new version and restarts into it, or (macOS) opens the release page. */
export async function install(): Promise<void> {
  if (!canInstall()) {
    await shell.openExternal(RELEASES)
    return
  }
  wire()
  if (!state.downloaded) {
    set({ progress: 0 })
    await autoUpdater.downloadUpdate()
  }
  // (the AppImage's new version starts before this one is gone: it must not find it still holding the place)
  app.releaseSingleInstanceLock()
  autoUpdater.quitAndInstall()
}
