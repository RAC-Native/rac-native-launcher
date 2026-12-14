// A game's git clone moved between its branches by the launcher itself, and its submodules (engine/: rac-engine, the engine
// the ports share) brought to the commit the checkout pins.
//
// The ports' own "setup --update" only follows the branches of its update channels (main, dev, a release's tag): on another
// branch it leaves the sources as they are. A "line" (SettingDef.line) is such a branch: the launcher updates it here and
// then runs the plain setup; and it leaves it here before the port's own update can follow its channels again.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

export type Run = (cmd: string, args: string[], cwd: string) => Promise<{ code: number; out: string }>

/** Where a clone was before a move, to go back to: its branch (undefined: detached) and commit. */
export interface Place {
  branch?: string
  commit: string
}

export type MoveResult = { ok: true; from: Place } | { ok: false; why: 'offline' | 'changes' | 'commits' | 'checkout' }

export const isClone = (dir: string): boolean => existsSync(join(dir, '.git'))

export const hasSubmodules = (dir: string): boolean => existsSync(join(dir, '.gitmodules'))

/** The submodules at the commits the checkout pins (a git command for a job: it prints its progress). */
export const SUBMODULES = ['git', 'submodule', 'update', '--init', '--recursive', '--progress']

export async function place(run: Run, dir: string): Promise<Place> {
  const commit = (await run('git', ['rev-parse', 'HEAD'], dir)).out.trim()
  const b = (await run('git', ['symbolic-ref', '--short', '-q', 'HEAD'], dir)).out.trim()
  return { branch: b || undefined, commit }
}

export async function fetchBranch(run: Run, dir: string, branch: string): Promise<boolean> {
  // (the refspec by hand: a clone made with --single-branch has no other branch's. The submodules have their own step)
  const args = ['fetch', '-q', '--tags', '--no-recurse-submodules', 'origin', `+refs/heads/${branch}:refs/remotes/origin/${branch}`]
  return (await run('git', args, dir)).code === 0
}

/** Checks out origin's newest `branch`. Nothing of the player's is lost: it stops at edited files and at commits that are
 * not on origin. (The submodules' commits are left out of "edited": an interrupted update leaves engine/ at another commit
 * than the checkout's, which is not an edit. `git submodule update` itself keeps files edited inside them.) */
export async function moveTo(run: Run, dir: string, branch: string): Promise<MoveResult> {
  const git = async (...args: string[]): Promise<{ code: number; out: string }> => run('git', args, dir)
  const from = await place(run, dir)
  if (!(await fetchBranch(run, dir, branch))) return { ok: false, why: 'offline' }
  const dirty = await git('status', '--porcelain', '--untracked-files=no', '--ignore-submodules=all')
  if (dirty.code !== 0 || dirty.out.trim()) return { ok: false, why: 'changes' }
  const target = `refs/remotes/origin/${branch}`
  const published = async (rev: string): Promise<boolean> =>
    !!(await git('for-each-ref', '--count=1', '--contains', rev, 'refs/remotes/origin', 'refs/tags')).out.trim()
  if (!(await published('HEAD'))) return { ok: false, why: 'commits' }
  // (checkout -B resets the local branch: never when it has commits of its own)
  const local = `refs/heads/${branch}`
  if ((await git('rev-parse', '-q', '--verify', local)).code === 0 && !(await published(local))) return { ok: false, why: 'commits' }
  if ((await git('checkout', '-q', '--no-recurse-submodules', '-B', branch, target)).code !== 0) return { ok: false, why: 'checkout' }
  return { ok: true, from }
}

/** Back to where the clone was before a move (the submodules are the caller's next step). */
export async function moveBack(run: Run, dir: string, p: Place): Promise<boolean> {
  const args = p.branch ? ['-B', p.branch, p.commit] : ['--detach', p.commit]
  return (await run('git', ['checkout', '-q', '--no-recurse-submodules', ...args], dir)).code === 0
}
