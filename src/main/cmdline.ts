// A command as cmd.exe takes it.

/** The arguments for cmd.exe as they go on its command line (spawn's windowsVerbatimArguments): each one that is not plain
 * text in quotes. Node puts quotes only around spaces, and cmd.exe ends the command at an & outside them: a disc image
 * called Ratchet_&_Clank.iso would reach the setup as "Ratchet_". */
export function cmdArgs(args: string[]): string[] {
  // (backslashes before the closing quote doubled: "C:\" would escape it. A Windows path cannot hold a quote)
  return args.map((a) => (/^[\w.\\/:+-]+$/.test(a) ? a : `"${a.replace(/"/g, '').replace(/\\+$/, '$&$&')}"`))
}

export const isCmd = (program: string): boolean => /^cmd(\.exe)?$/i.test(program)
