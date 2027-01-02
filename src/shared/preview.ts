import type { GameManifest } from './types'

/** A port that is not open to players yet ("preview" in its manifest), as they see it: an uncharted planet, as any planned game.
 * Its repository, disc and commands are left out, so nothing of the launcher can offer them. */
export function asPlayersSee(m: GameManifest): GameManifest {
  const { id, order, title, fullTitle, kicker, accent, l10n, coverPlanet, planets } = m
  return { id, order, title, fullTitle, kicker, accent, status: 'planned', l10n, coverPlanet, planets }
}

/** Whether a developer asked for the preview of a game: LAUNCHER_PREVIEW (ids, separated by commas) or launcher.json's
 * "games": {"<id>": {"preview": true}}. */
export function asksPreview(id: string, env: string | undefined, stored: unknown): boolean {
  return stored === true || (env ?? '').split(',').some((x) => x.trim() === id)
}
