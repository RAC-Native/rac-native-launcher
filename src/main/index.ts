import { app, BrowserWindow, clipboard, dialog, ipcMain, screen, shell } from 'electron'
import { join } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import type { EnvInfo, GameManifest, Prefs } from '@shared/types'
import * as games from './games'
import * as backups from './backups'
import * as steam from './steam'
import * as artwork from './artwork'
import * as files from './files'
import * as diag from './diag'
import * as updater from './updater'
import { readSettings, settingsFolder, writeSettings } from './settings'
import { tr } from './lang'
import { configDir, defaultInstallDir } from './paths'
import { packChoice, discCode } from './packs'
import { installPack, offerState, packBusy, packFolder, removePack } from './packInstall'
import packWorker from './packWorker?modulePath'
import { readsPacks } from '@shared/settings'
import type { OfferAction, PackAction } from '@shared/types'
import * as store from './store'

// development: LAUNCHER_USER_DATA keeps the launcher's state elsewhere; LAUNCHER_SHOT=<file.png> saves a picture of
// the window a moment after it loads, then quits; LAUNCHER_START=<screen>:<game> opens that screen first
if (process.env.LAUNCHER_USER_DATA) app.setPath('userData', process.env.LAUNCHER_USER_DATA)

// one launcher at a time (per state folder): a second one would not know the game or the setup the first one runs, and each
// would write its own copy of launcher.json over the other's. Started again, it brings the first one's window back.
const first = !!process.env.LAUNCHER_SHOT || app.requestSingleInstanceLock()
if (!first) app.quit()

let win: BrowserWindow | null = null
/** the player said to quit though a game or a job runs: not asked again */
let quitAnyway = false
/** the window was full screen when a game started: it goes back to full screen when the game closes */
let wasFullscreen = false
/** the launcher itself is leaving or entering full screen (to step aside for a game): not the user's choice */
let selfFullscreen = false

/** Stops the controllers' motors (the renderer does it), at most a moment: an effect cut short by the process ending goes on for good. */
async function stopRumble(): Promise<void> {
  if (!win || win.isDestroyed()) return
  await Promise.race([
    win.webContents.executeJavaScript('window.__stopRumble ? window.__stopRumble() : null').catch(() => undefined),
    new Promise((r) => setTimeout(r, 300))
  ])
}

/** Opens the interface in a window, at a screen (#library:rac2) or a picture (#art:rac2:portrait). */
function loadRenderer(w: BrowserWindow, hash: string): Promise<void> {
  if (process.env.ELECTRON_RENDERER_URL) return w.loadURL(process.env.ELECTRON_RENDERER_URL + (hash ? `#${hash}` : ''))
  return w.loadFile(join(__dirname, '../renderer/index.html'), { hash })
}

/** The saved place, if it is still on a screen (a monitor unplugged since). */
function savedBounds(): Partial<Electron.Rectangle> & { width: number; height: number } {
  const w = store.windowState()
  const [ew, eh] = (process.env.LAUNCHER_SIZE ?? '').split('x').map(Number)
  if (ew && eh) return { width: ew, height: eh }
  if (!w) return { width: 1280, height: 800 }
  if (w.x !== undefined && w.y !== undefined) {
    const on = screen.getAllDisplays().some((d) => {
      const a = d.workArea
      return w.x! + 80 > a.x && w.x! < a.x + a.width - 80 && w.y! >= a.y - 10 && w.y! < a.y + a.height - 60
    })
    if (on) return { x: w.x, y: w.y, width: w.width, height: w.height }
  }
  return { width: w.width, height: w.height }
}

function rememberWindow(): void {
  if (!win || process.env.LAUNCHER_SHOT) return
  const fullscreen = win.isFullScreen()
  const maximized = win.isMaximized()
  const old = store.windowState()
  // (full screen and maximized keep the normal size from before)
  const b = fullscreen || maximized ? (old ?? win.getNormalBounds()) : win.getBounds()
  store.setWindowState({ x: b.x, y: b.y, width: b.width, height: b.height, maximized, fullscreen })
}

/** The layout is made for 1280x800: a bigger window zooms everything in proportion, times the chosen scale. */
function fit(): void {
  if (!win) return
  const [cw, ch] = win.getContentSize()
  const auto = Math.min(2, Math.max(1, Math.min(cw / 1280, ch / 800)))
  const scale = store.prefs().uiScale
  // (a chosen scale is relative to the auto zoom; the window's minimum size keeps the layout from breaking)
  win.webContents.setZoomFactor(scale ? Math.max(0.75, auto * (scale / 100)) : auto)
}

function createWindow(): void {
  const b = savedBounds()
  const p = store.prefs()
  const startFull = !process.env.LAUNCHER_SHOT && (p.fullscreen || store.windowState()?.fullscreen === true)
  win = new BrowserWindow({
    ...b,
    minWidth: process.env.LAUNCHER_SIZE ? 320 : 1024,
    minHeight: process.env.LAUNCHER_SIZE ? 320 : 640,
    // (only set when wanted: an explicit `fullscreen: false` disables the full screen button on macOS)
    ...(startFull ? { fullscreen: true } : {}),
    backgroundColor: '#050814',
    title: 'RAC Native Launcher',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      autoplayPolicy: 'no-user-gesture-required', // (the sounds answer the controller too, which is no gesture)
      nodeIntegration: false
    }
  })
  if (!startFull && store.windowState()?.maximized) win.maximize()
  // (a test capture never takes the focus: keys typed elsewhere must not reach the launcher)
  win.once('ready-to-show', () => (process.env.LAUNCHER_SHOT ? win?.showInactive() : win?.show()))
  // links open in the system browser, never inside the launcher
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.on('resize', fit)
  win.webContents.on('did-finish-load', fit)
  let saveTimer: NodeJS.Timeout | undefined
  const later = (): void => {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(rememberWindow, 400)
  }
  for (const ev of ['resize', 'move', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen'] as const) win.on(ev as 'resize', later)
  // (asked while the window is still there: after it, "keep it open" would leave a launcher without one. macOS keeps the
  // app without a window, and asks at its quit)
  win.on('close', (e) => {
    if (process.platform !== 'darwin' && !mayQuit()) return e.preventDefault()
    clearTimeout(saveTimer)
    rememberWindow()
  })
  // (whatever happens after that finds no window, not a destroyed one: a game that ends, a job's messages)
  win.once('closed', () => (win = null))
  // full screen entered or left by the system (the green button, the menu, ⌃⌘F) is the preference too
  win.on('enter-full-screen', () => syncFullscreen(true))
  win.on('leave-full-screen', () => syncFullscreen(false))
  void loadRenderer(win, process.env.LAUNCHER_START ?? '')
  const shot = process.env.LAUNCHER_SHOT
  if (shot) {
    win.webContents.on('console-message', (e) => console.log('[renderer]', e.message))
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        if (process.env.LAUNCHER_EVAL) console.log('[eval]', await win!.webContents.executeJavaScript(process.env.LAUNCHER_EVAL))
        // (a window in the background may not have painted the last change yet)
        win!.webContents.invalidate()
        await new Promise((r) => setTimeout(r, 300))
        const img = await win!.webContents.capturePage()
        await writeFile(shot, img.toPNG())
        app.exit(0)
      }, Number(process.env.LAUNCHER_SHOT_DELAY ?? 2500))
    })
  }
}

function withSettings(id: string): GameManifest {
  const m = games.manifest(id)
  if (!m.project) throw new Error(tr('err.noSettings', { game: m.title }))
  return m
}

/** Out of the way while a game runs (macOS cannot minimize a full screen window: it leaves full screen first). */
function syncFullscreen(v: boolean): void {
  if (selfFullscreen || process.env.LAUNCHER_SHOT) return
  if (store.prefs().fullscreen === v) return
  store.setPrefs({ fullscreen: v })
  win?.webContents.send('prefs-changed', store.prefs())
}

function stepAside(): void {
  if (!win) return
  wasFullscreen = win.isFullScreen()
  if (wasFullscreen && process.platform === 'darwin') {
    selfFullscreen = true
    win.once('leave-full-screen', () => {
      selfFullscreen = false
      win?.minimize()
    })
    win.setFullScreen(false)
  } else win.minimize()
}

function comeBack(): void {
  if (!win) return
  if (win.isMinimized()) win.restore()
  if (wasFullscreen && !win.isFullScreen()) {
    selfFullscreen = true
    win.once('enter-full-screen', () => (selfFullscreen = false))
    win.setFullScreen(true)
  }
  wasFullscreen = false
  win.focus()
}

function envInfo(): EnvInfo {
  return {
    version: app.getVersion(),
    platform: process.platform,
    packaged: app.isPackaged,
    steamDeck: store.STEAM_DECK,
    bigPicture: store.BIG_PICTURE,
    locales: app.getPreferredSystemLanguages()
  }
}

function registerIpc(): void {
  games.onEvent((e) => win?.webContents.send('game-event', e))
  updater.onUpdate((u) => win?.webContents.send('launcher-update', u))
  ipcMain.handle('games', () => games.loadManifests())
  ipcMain.handle('status', (_e, id: string) => games.status(id))
  ipcMain.handle('defaultDir', (_e, id: string) => games.defaultDir(id))
  ipcMain.handle('installDirFor', (_e, id: string, picked: string) => games.installDirFor(id, picked))
  ipcMain.handle('checkDisc', (_e, path: string) => games.checkDisc(path))
  ipcMain.handle('pickIso', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: tr('dlg.pickIso'),
      properties: ['openFile'],
      filters: [{ name: tr('dlg.isoFilter'), extensions: ['iso'] }, { name: tr('dlg.allFiles'), extensions: ['*'] }]
    })
    return r.canceled || !r.filePaths[0] ? null : games.checkDisc(r.filePaths[0])
  })
  ipcMain.handle('pickFolder', async () => {
    const r = await dialog.showOpenDialog(win!, { title: tr('dlg.pickFolder'), properties: ['openDirectory', 'createDirectory'] })
    return r.canceled ? null : (r.filePaths[0] ?? null)
  })
  ipcMain.handle('locate', (_e, id: string, dir: string) => games.locate(id, dir))
  ipcMain.handle('install', (_e, id: string, iso: string, dir?: string) => games.install(id, iso, dir))
  ipcMain.handle('update', (_e, id: string) => games.update(id))
  ipcMain.on('answer-container', (_e, id: string, yes: boolean) => games.answerContainer(id, yes === true))
  ipcMain.handle('cancel', (_e, id: string) => games.cancel(id))
  ipcMain.handle('checkUpdates', (_e, id: string) => games.checkUpdates(id))
  ipcMain.handle('launch', async (_e, id: string) => {
    const mode = store.prefs().onLaunch
    await games.launch(id, () => (mode === 'keep' ? win?.focus() : comeBack()), mode === 'quit')
    if (mode === 'minimize') stepAside()
    // (the game is its own process: it keeps running; a moment first: a start that fails is reported, and the launcher stays.
    // It stays too while it installs or updates another game)
    if (mode === 'quit') {
      setTimeout(() => {
        if (games.isRunning(id) && !games.anyJob()) void stopRumble().then(() => app.exit(0))
      }, 1500)
    }
  })
  ipcMain.handle('pack', async (_e, id: string, action: PackAction) => {
    const m = withSettings(id)
    const s = await games.status(id)
    if (!s.built || !readsPacks(s.knows ?? [])) throw new Error(tr('pack.update'))
    if (!action || !['read', 'pick', 'enable', 'disable', 'remove'].includes(action.kind)) throw new Error(tr('pack.name'))
    if (action.kind !== 'read' && (s.running || s.busy)) throw new Error(tr('err.busy'))
    const installed = s.iso ? discCode((await games.checkDisc(s.iso)).boot ?? '') : ''
    return packChoice(configDir(m.project!), id, installed, action)
  })
  ipcMain.handle('offer', async (_e, id: string, packId: string, action: OfferAction) => {
    const m = withSettings(id)
    const pack = m.texturePacks?.find((p) => p.id === packId)
    const s = await games.status(id)
    if (!pack || !s.built || !readsPacks(s.knows ?? [])) throw new Error(tr('pack.update'))
    const root = join(defaultInstallDir('texture-packs'), pack.id)
    // (a Linux desktop that names no downloads folder gives the home folder)
    const named = app.getPath('downloads')
    const downloads = named === app.getPath('home') ? join(named, 'Downloads') : named
    const read = (): ReturnType<typeof offerState> => offerState(root, downloads, pack)
    if (action.kind === 'read' || packBusy(root)) return read()
    if (s.running || s.busy) throw new Error(tr('err.busy'))
    const dir = configDir(m.project!)
    const use = (): Promise<unknown> => packChoice(dir, id, '', { kind: 'pick', path: packFolder(root, pack) })
    if (action.kind === 'install') {
      const error = await installPack(root, pack, action.path, packWorker)
      if (error) return { ...(await read()), error }
      // (a game started meanwhile may be writing its own choices: the pack is turned on from the page then)
      if (!(await games.status(id)).running) await use()
    } else if (action.kind === 'use') await use()
    else if (action.kind === 'remove') {
      if ((await packChoice(dir, id, '', { kind: 'read' })).path === packFolder(root, pack)) await packChoice(dir, id, '', { kind: 'remove' })
      await removePack(root)
    }
    return read()
  })
  ipcMain.handle('readSettings', (_e, id: string) => readSettings(withSettings(id)))
  ipcMain.handle('writeSettings', (_e, id: string, values: Record<string, string>) => writeSettings(withSettings(id), values))
  ipcMain.handle('pickFile', async (_e, kind: 'iso' | 'zip' | '7z') => {
    const r = await dialog.showOpenDialog(win!, {
      title: kind === 'iso' ? tr('dlg.pickIso') : kind === '7z' ? tr('fb.pick7z') : tr('dlg.pickZip'),
      properties: ['openFile'],
      filters: [kind === 'iso' ? { name: tr('dlg.isoFilter'), extensions: ['iso'] } : { name: kind === '7z' ? '7z' : tr('dlg.zipFilter'), extensions: [kind] }, { name: tr('dlg.allFiles'), extensions: ['*'] }]
    })
    return r.canceled ? null : (r.filePaths[0] ?? null)
  })
  ipcMain.handle('action', (_e, id: string, key: string, picked?: string) => games.action(id, key, picked))
  ipcMain.handle('open', async (_e, id: string, what: 'game' | 'saves' | 'settings' | 'logs') => {
    const s = await games.status(id)
    const p = what === 'game' ? s.dir : what === 'saves' ? games.savesDir(id) : what === 'logs' ? games.logsDir(id) : settingsFolder(withSettings(id))
    if (!p) throw new Error(tr('err.noFolder'))
    await mkdir(p, { recursive: true })
    const err = await shell.openPath(p)
    if (err) throw new Error(err)
    return p
  })
  ipcMain.handle('quit', () => app.quit())

  ipcMain.handle('env', () => envInfo())
  ipcMain.handle('prefs', () => store.prefs())
  ipcMain.handle('setPrefs', (_e, p: Partial<Prefs>) => {
    const out = store.setPrefs(p)
    if ('uiScale' in p) fit()
    // (the preference and the window agree: choosing it goes to full screen or out of it now)
    if ('fullscreen' in p && win && win.isFullScreen() !== !!p.fullscreen) win.setFullScreen(!!p.fullscreen)
    return out
  })
  ipcMain.handle('toggleFullscreen', () => {
    if (!win) return false
    const v = !win.isFullScreen()
    win.setFullScreen(v)
    return v
  })

  ipcMain.handle('backups', (_e, id: string) => backups.list(id))
  ipcMain.handle('backup', (_e, id: string) => backups.make(id, games.cardDir(id), 'manual', false, games.oldSavesDirs(id)))
  ipcMain.handle('restore', async (_e, id: string, backupId: string) => {
    if ((await games.status(id)).running) throw new Error(tr('err.closeFirst'))
    await backups.restore(id, games.cardDir(id), backupId, games.oldSavesDirs(id))
  })

  ipcMain.handle('addToSteam', async (_e, id: string | null, mode: 'ask' | 'close' | 'anyway') => {
    let sc: Omit<steam.Shortcut, 'art'>
    if (id) {
      const m = games.manifest(id)
      const s = await games.status(id)
      const exe = await games.exePath(id)
      if (!s.dir || !s.built || !exe) throw new Error(tr('err.notBuilt', { game: m.title }))
      const args = games.runArgs(id, s)
      if (args.some((a) => a === '')) throw new Error(tr('err.noDisc'))
      sc = { name: m.fullTitle, exe, startDir: s.dir, args }
    } else sc = { name: 'RAC Native Launcher', ...steam.launcherShortcut() }
    const art: steam.Shortcut['art'] = {}
    for (const k of Object.keys(artwork.ART_SIZE) as artwork.ArtKind[]) {
      try {
        art[k] = await artwork.render(loadRenderer, id ?? 'launcher', k)
      } catch {
        // (a picture that could not be drawn: Steam shows its own)
      }
    }
    return steam.add({ ...sc, art }, mode)
  })

  ipcMain.handle('listDir', (_e, path: string | null, kind: 'iso' | 'folder' | 'zip' | '7z') => files.listDir(path, kind))
  ipcMain.handle('places', () => files.places())
  ipcMain.handle('diskSpace', (_e, id: string, dir: string) => files.diskSpace(dir, games.manifest(id).diskGB ?? 8))

  ipcMain.handle('systemInfo', async (_e, id?: string) => {
    const m = id ? games.manifest(id) : undefined
    return diag.systemInfo(m, id ? (await games.status(id)).dir : undefined)
  })
  ipcMain.handle('copyText', (_e, text: string) => clipboard.writeText(text))
  ipcMain.handle('openLog', async (_e, id: string) => {
    const err = await shell.openPath(diag.logFile(id))
    if (err) throw new Error(err)
  })
  ipcMain.handle('report', async (_e, id: string, crash) => diag.report(games.manifest(id), (await games.status(id)).dir, crash))

  ipcMain.handle('checkLauncherUpdate', () => updater.check())
  ipcMain.handle('installLauncherUpdate', () => updater.install())
}

app.on('second-instance', () => {
  if (!win) return app.isReady() ? createWindow() : undefined
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
})

app.whenReady().then(() => {
  if (!first) return
  games.loadManifests()
  registerIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

/** An install or update in progress goes on only while the launcher is open: asks before closing (once). */
function mayQuit(): boolean {
  if (quitAnyway || !games.anyRunning()) return true
  const box: Electron.MessageBoxSyncOptions = {
    type: 'question',
    buttons: [tr('dlg.keepOpen'), tr('dlg.quitAnyway')],
    defaultId: 0,
    cancelId: 0,
    message: tr('dlg.stillRunning'),
    detail: tr('dlg.stillRunningDetail')
  }
  quitAnyway = (win ? dialog.showMessageBoxSync(win, box) : dialog.showMessageBoxSync(box)) === 1
  return quitAnyway
}

let rumbleStopped = false
app.on('before-quit', (e) => {
  if (!mayQuit()) return e.preventDefault()
  // the controllers' motors stopped first, then the quit again
  if (rumbleStopped || !win || win.isDestroyed()) return
  e.preventDefault()
  rumbleStopped = true
  void stopRumble().then(() => app.quit())
})
