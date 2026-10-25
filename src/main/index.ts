import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { join } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import * as games from './games'
import { configDir } from './paths'
import { readSettings, writeSettings } from './settings'

// Steam Deck / SteamOS game mode: full screen, sized for the 1280x800 screen.
const STEAM_DECK = process.env.SteamDeck === '1' || process.env.SteamGamepadUI === '1'

// development: LAUNCHER_USER_DATA keeps the launcher's state elsewhere; LAUNCHER_SHOT=<file.png> saves a picture of
// the window a moment after it loads, then quits; LAUNCHER_START=<screen>:<game> opens that screen first
if (process.env.LAUNCHER_USER_DATA) app.setPath('userData', process.env.LAUNCHER_USER_DATA)

let win: BrowserWindow | null = null

function createWindow(): void {
  const [w, h] = (process.env.LAUNCHER_SIZE ?? '').split('x').map(Number)
  win = new BrowserWindow({
    width: w || 1280,
    height: h || 800,
    minWidth: 1024,
    minHeight: 640,
    // (only set when wanted: an explicit `fullscreen: false` disables the full screen button on macOS)
    ...(STEAM_DECK ? { fullscreen: true } : {}),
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
  // (a test capture never takes the focus: keys typed elsewhere must not reach the launcher)
  win.once('ready-to-show', () => (process.env.LAUNCHER_SHOT ? win?.showInactive() : win?.show()))
  // links open in the system browser, never inside the launcher
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  // the layout is made for 1280x800: a bigger window (full screen) zooms everything in proportion
  const fit = (): void => {
    if (!win) return
    const [cw, ch] = win.getContentSize()
    win.webContents.setZoomFactor(Math.min(2, Math.max(1, Math.min(cw / 1280, ch / 800))))
  }
  win.on('resize', fit)
  win.webContents.on('did-finish-load', fit)
  const hash = process.env.LAUNCHER_START ?? ''
  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(process.env.ELECTRON_RENDERER_URL + (hash ? `#${hash}` : ''))
  else void win.loadFile(join(__dirname, '../renderer/index.html'), { hash })
  const shot = process.env.LAUNCHER_SHOT
  if (shot) {
    win.webContents.on('console-message', (e) => console.log('[renderer]', e.message))
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        if (process.env.LAUNCHER_EVAL) console.log('[eval]', await win!.webContents.executeJavaScript(process.env.LAUNCHER_EVAL))
        const img = await win!.webContents.capturePage()
        await writeFile(shot, img.toPNG())
        app.exit(0)
      }, Number(process.env.LAUNCHER_SHOT_DELAY ?? 2500))
    })
  }
}

function settingsProject(id: string): string {
  const m = games.manifest(id)
  if (!m.project) throw new Error(`${m.title} has no settings yet.`)
  return m.project
}

function registerIpc(): void {
  games.onEvent((e) => win?.webContents.send('game-event', e))
  ipcMain.handle('games', () => games.loadManifests())
  ipcMain.handle('status', (_e, id: string) => games.status(id))
  ipcMain.handle('defaultDir', (_e, id: string) => games.defaultDir(id))
  ipcMain.handle('checkDisc', (_e, path: string) => games.checkDisc(path))
  ipcMain.handle('pickIso', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Choose your disc image',
      properties: ['openFile'],
      filters: [{ name: 'PS2 disc image', extensions: ['iso'] }, { name: 'All files', extensions: ['*'] }]
    })
    return r.canceled || !r.filePaths[0] ? null : games.checkDisc(r.filePaths[0])
  })
  ipcMain.handle('pickFolder', async () => {
    const r = await dialog.showOpenDialog(win!, { title: 'Choose a folder', properties: ['openDirectory', 'createDirectory'] })
    return r.canceled ? null : (r.filePaths[0] ?? null)
  })
  ipcMain.handle('locate', (_e, id: string, dir: string) => games.locate(id, dir))
  ipcMain.handle('install', (_e, id: string, iso: string, dir?: string) => games.install(id, iso, dir))
  ipcMain.handle('update', (_e, id: string) => games.update(id))
  ipcMain.handle('cancel', (_e, id: string) => games.cancel(id))
  ipcMain.handle('checkUpdates', (_e, id: string) => games.checkUpdates(id))
  ipcMain.handle('launch', async (_e, id: string) => {
    await games.launch(id, () => {
      // back to the launcher when the game closes
      if (win?.isMinimized()) win.restore()
      win?.focus()
    })
    win?.minimize()
  })
  ipcMain.handle('readSettings', (_e, id: string) => readSettings(settingsProject(id)))
  ipcMain.handle('writeSettings', (_e, id: string, values: Record<string, string>) => writeSettings(settingsProject(id), values))
  ipcMain.handle('open', async (_e, id: string, what: 'game' | 'saves' | 'settings') => {
    const s = await games.status(id)
    const p = what === 'game' ? s.dir : what === 'saves' ? games.savesDir(id) : configDir(settingsProject(id))
    if (!p) throw new Error('That folder does not exist yet.')
    await mkdir(p, { recursive: true })
    const err = await shell.openPath(p)
    if (err) throw new Error(err)
    return p
  })
  ipcMain.handle('quit', () => app.quit())
}

app.whenReady().then(() => {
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

// an install or update in progress keeps running only while the launcher is open: ask before closing
app.on('before-quit', (e) => {
  if (!games.anyRunning() || !win) return
  const choice = dialog.showMessageBoxSync(win, {
    type: 'question',
    buttons: ['Keep the launcher open', 'Quit anyway'],
    defaultId: 0,
    message: 'A game, an install or an update is still running.',
    detail: 'Quitting stops an install or update; a running game keeps running.'
  })
  if (choice === 0) e.preventDefault()
})
