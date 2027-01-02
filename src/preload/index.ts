import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { GameEvent, LauncherApi, LauncherUpdate, Prefs } from '@shared/types'

const api: LauncherApi = {
  platform: process.platform,
  games: () => ipcRenderer.invoke('games'),
  status: (id) => ipcRenderer.invoke('status', id),
  defaultDir: (id) => ipcRenderer.invoke('defaultDir', id),
  installDirFor: (id, picked) => ipcRenderer.invoke('installDirFor', id, picked),
  pickIso: () => ipcRenderer.invoke('pickIso'),
  checkDisc: (path) => ipcRenderer.invoke('checkDisc', path),
  pack: (id, action) => ipcRenderer.invoke('pack', id, action),
  offer: (id, pack, action) => ipcRenderer.invoke('offer', id, pack, action),
  pickFolder: () => ipcRenderer.invoke('pickFolder'),
  locate: (id, dir) => ipcRenderer.invoke('locate', id, dir),
  install: (id, iso, dir) => ipcRenderer.invoke('install', id, iso, dir),
  update: (id) => ipcRenderer.invoke('update', id),
  answerContainer: (id, yes) => ipcRenderer.send('answer-container', id, yes),
  cancel: (id) => ipcRenderer.invoke('cancel', id),
  checkUpdates: (id) => ipcRenderer.invoke('checkUpdates', id),
  launch: (id) => ipcRenderer.invoke('launch', id),
  readSettings: (id) => ipcRenderer.invoke('readSettings', id),
  writeSettings: (id, values) => ipcRenderer.invoke('writeSettings', id, values),
  pickFile: (kind) => ipcRenderer.invoke('pickFile', kind),
  action: (id, key, picked) => ipcRenderer.invoke('action', id, key, picked),
  open: (id, what) => ipcRenderer.invoke('open', id, what),
  quit: () => ipcRenderer.invoke('quit'),
  onEvent: (cb) => {
    const fn = (_e: unknown, ev: GameEvent): void => cb(ev)
    ipcRenderer.on('game-event', fn)
    return () => ipcRenderer.removeListener('game-event', fn)
  },

  env: () => ipcRenderer.invoke('env'),
  prefs: () => ipcRenderer.invoke('prefs'),
  setPrefs: (p) => ipcRenderer.invoke('setPrefs', p),
  toggleFullscreen: () => ipcRenderer.invoke('toggleFullscreen'),
  pathOf: (file) => webUtils.getPathForFile(file),

  backups: (id) => ipcRenderer.invoke('backups', id),
  backup: (id) => ipcRenderer.invoke('backup', id),
  restore: (id, backupId) => ipcRenderer.invoke('restore', id, backupId),

  addToSteam: (id, mode) => ipcRenderer.invoke('addToSteam', id, mode),

  listDir: (path, kind) => ipcRenderer.invoke('listDir', path, kind),
  places: () => ipcRenderer.invoke('places'),
  diskSpace: (id, dir) => ipcRenderer.invoke('diskSpace', id, dir),

  systemInfo: (id) => ipcRenderer.invoke('systemInfo', id),
  copyText: (text) => ipcRenderer.invoke('copyText', text),
  openLog: (id) => ipcRenderer.invoke('openLog', id),
  report: (id, crash) => ipcRenderer.invoke('report', id, crash),

  checkLauncherUpdate: () => ipcRenderer.invoke('checkLauncherUpdate'),
  installLauncherUpdate: () => ipcRenderer.invoke('installLauncherUpdate'),
  onPrefs: (cb) => {
    const fn = (_e: unknown, p: Prefs): void => cb(p)
    ipcRenderer.on('prefs-changed', fn)
    return () => ipcRenderer.removeListener('prefs-changed', fn)
  },
  onLauncherUpdate: (cb) => {
    const fn = (_e: unknown, u: LauncherUpdate): void => cb(u)
    ipcRenderer.on('launcher-update', fn)
    return () => ipcRenderer.removeListener('launcher-update', fn)
  }
}

contextBridge.exposeInMainWorld('launcher', api)
