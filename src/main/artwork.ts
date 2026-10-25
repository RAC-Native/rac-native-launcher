// Steam's library pictures for a game (or the launcher), drawn by the interface itself: a hidden window opens the
// renderer on #art:<id>:<kind>, which draws only that picture (the planets, the title, the fonts) and says when it is
// ready; the window's page is then captured at that size.
import { BrowserWindow } from 'electron'
import { join } from 'node:path'
import type { Shortcut } from './steam'

export type ArtKind = keyof Shortcut['art']

export const ART_SIZE: Record<ArtKind, [number, number]> = {
  portrait: [600, 900],
  wide: [920, 430],
  hero: [1920, 620],
  logo: [1280, 400],
  icon: [256, 256]
}

export async function render(load: (w: BrowserWindow, hash: string) => Promise<void>, id: string, kind: ArtKind): Promise<Buffer> {
  const [width, height] = ART_SIZE[kind]
  const win = new BrowserWindow({
    width,
    height,
    show: false,
    frame: false,
    transparent: kind === 'logo' || kind === 'icon',
    useContentSize: true,
    enableLargerThanScreen: true,
    webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, preload: join(__dirname, '../preload/index.js') }
  })
  try {
    win.setContentSize(width, height)
    await load(win, `art:${id}:${kind}`)
    win.webContents.setZoomFactor(1)
    // the page sets window.artReady once the fonts are in and the picture is drawn
    for (let i = 0; i < 100; i++) {
      if (await win.webContents.executeJavaScript('!!window.artReady')) break
      await new Promise((r) => setTimeout(r, 50))
    }
    await new Promise((r) => setTimeout(r, 120))
    const img = await win.webContents.capturePage({ x: 0, y: 0, width, height })
    return img.resize({ width, height, quality: 'best' }).toPNG()
  } finally {
    win.destroy()
  }
}
