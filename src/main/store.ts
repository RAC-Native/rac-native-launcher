// The launcher's own state (userData/launcher.json): where each game was installed or located.
import { app } from 'electron'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'

interface StoreData {
  games: Record<string, { dir?: string }>
  lastGame?: string
}

let cache: StoreData | null = null

function file(): string {
  return join(app.getPath('userData'), 'launcher.json')
}

export function load(): StoreData {
  if (cache) return cache
  try {
    cache = JSON.parse(readFileSync(file(), 'utf8')) as StoreData
    cache.games ??= {}
  } catch {
    cache = { games: {} }
  }
  return cache
}

export function save(): void {
  const f = file()
  mkdirSync(dirname(f), { recursive: true })
  writeFileSync(f, JSON.stringify(load(), null, 2))
}

export function gameDir(id: string): string | undefined {
  return load().games[id]?.dir
}

export function setGameDir(id: string, dir: string): void {
  const d = load()
  d.games[id] = { ...d.games[id], dir }
  save()
}
