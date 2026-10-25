// The ports' own folders, the same way they compute them (rac2-native src/platform/platform_*.cpp):
// settings in config_dir(), memory card and progress in data_dir().
import { homedir } from 'node:os'
import { join } from 'node:path'

const env = process.env

/** ~/Library/Application Support/<p> (macOS), $XDG_CONFIG_HOME/<p> or ~/.config/<p> (Linux), %APPDATA%\<p> (Windows). */
export function configDir(project: string): string {
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support', project)
  if (process.platform === 'win32') return join(env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), project)
  return join(env.XDG_CONFIG_HOME || join(homedir(), '.config'), project)
}

/** Same as configDir on macOS and Windows; $XDG_DATA_HOME/<p> or ~/.local/share/<p> on Linux. */
export function dataDir(project: string): string {
  if (process.platform === 'darwin' || process.platform === 'win32') return configDir(project)
  return join(env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), project)
}

/** Where a new install goes: ~/RAC-Native/<project>. */
export function defaultInstallDir(project: string): string {
  return join(homedir(), 'RAC-Native', project)
}
