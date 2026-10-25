// "Add to Steam" from the interface: asks before closing Steam (it must be closed for the change to stay), then
// reports what happened.
import { ask } from './components/Modal'
import { api, type Ctx } from './state'
import { t } from './prefs'

let busy = false

export async function addToSteam(ctx: Ctx, id: string | null): Promise<void> {
  if (busy) return
  busy = true
  try {
    ctx.toast(t('steam.working'), 'info')
    let r = await api.addToSteam(id, 'ask')
    if (!r.ok && r.steamRunning) {
      const answers = r.inside ? [t('steam.anyway'), t('common.cancel')] : [t('steam.closeAndAdd'), t('steam.anyway'), t('common.cancel')]
      const i = await ask(t('steam.add'), r.message, answers)
      if (i < 0 || answers[i] === t('common.cancel')) return
      r = await api.addToSteam(id, answers[i] === t('steam.closeAndAdd') ? 'close' : 'anyway')
    }
    ctx.toast(r.message, r.ok ? 'info' : 'error')
  } catch (e) {
    ctx.toast((e as Error).message)
  } finally {
    busy = false
  }
}
