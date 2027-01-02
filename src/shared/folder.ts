/** The character of an install folder's path that the games cannot be built with on Windows, if there is one. Their setups
 * (tools/windows/toolchain.ps1) refuse the same: accents and other non-English letters stop CMake's downloads, cmd.exe takes
 * & and ^ for its own, ; splits PATH, [ is a wildcard for PowerShell. ( , and = are a problem only in a path without spaces,
 * which CMake leaves out of quotes: Program Files (x86) is fine. */
export function badFolderChar(dir: string): string | undefined {
  return /[^\x00-\x7f]|[&^;[]/u.exec(dir)?.[0] ?? (dir.includes(' ') ? undefined : /[(,=]/.exec(dir)?.[0])
}
