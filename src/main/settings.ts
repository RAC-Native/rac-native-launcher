// A port's settings.ini: one "key=value" a line. Unknown keys and their order are kept as they are.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { configDir } from './paths'

export function settingsFile(project: string): string {
  return join(configDir(project), 'settings.ini')
}

export async function readSettings(project: string): Promise<Record<string, string>> {
  let text = ''
  try {
    text = await readFile(settingsFile(project), 'utf8')
  } catch {
    return {}
  }
  const out: Record<string, string> = {}
  for (const line of text.split(/\r?\n/)) {
    const i = line.indexOf('=')
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return out
}

export async function writeSettings(project: string, values: Record<string, string>): Promise<void> {
  const f = settingsFile(project)
  let lines: string[] = []
  try {
    lines = (await readFile(f, 'utf8')).split(/\r?\n/)
  } catch {
    /* a new file */
  }
  const left = { ...values }
  lines = lines.map((line) => {
    const i = line.indexOf('=')
    if (i <= 0) return line
    const k = line.slice(0, i).trim()
    if (!(k in left)) return line
    const v = left[k]
    delete left[k]
    return `${k}=${v}`
  })
  while (lines.length && lines[lines.length - 1] === '') lines.pop()
  for (const [k, v] of Object.entries(left)) lines.push(`${k}=${v}`)
  await mkdir(configDir(project), { recursive: true })
  await writeFile(f, lines.join('\n') + '\n')
}
