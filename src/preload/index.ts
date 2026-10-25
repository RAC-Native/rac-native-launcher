import { contextBridge, ipcRenderer } from 'electron'
import type { GameEvent, LauncherApi } from '@shared/types'

const api: LauncherApi = {
  platform: process.platform,
  games: () => ipcRenderer.invoke('games'),
  status: (id) => ipcRenderer.invoke('status', id),
  defaultDir: (id) => ipcRenderer.invoke('defaultDir', id),
  pickIso: () => ipcRenderer.invoke('pickIso'),
  checkDisc: (path) => ipcRenderer.invoke('checkDisc', path),
  pickFolder: () => ipcRenderer.invoke('pickFolder'),
  locate: (id, dir) => ipcRenderer.invoke('locate', id, dir),
  install: (id, iso, dir) => ipcRenderer.invoke('install', id, iso, dir),
  update: (id) => ipcRenderer.invoke('update', id),
  cancel: (id) => ipcRenderer.invoke('cancel', id),
  checkUpdates: (id) => ipcRenderer.invoke('checkUpdates', id),
  launch: (id) => ipcRenderer.invoke('launch', id),
  readSettings: (id) => ipcRenderer.invoke('readSettings', id),
  writeSettings: (id, values) => ipcRenderer.invoke('writeSettings', id, values),
  open: (id, what) => ipcRenderer.invoke('open', id, what),
  quit: () => ipcRenderer.invoke('quit'),
  onEvent: (cb) => {
    const fn = (_e: unknown, ev: GameEvent): void => cb(ev)
    ipcRenderer.on('game-event', fn)
    return () => ipcRenderer.removeListener('game-event', fn)
  }
}

contextBridge.exposeInMainWorld('launcher', api)
