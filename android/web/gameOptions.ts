import {settingText} from '../../src/shared/settings'
import type {GameManifest} from '../../src/shared/types'

// Android uses a native surface and Vulkan. PC window management, downloads
// and launch flags don't map to values that the Android runtimes can use.
const omit=new Set(['renderer','display','fullscreen','window','update_channel','update_check_off','focus_pause'])
export function gameOptions(game:GameManifest) {
  return (game.settings??[]).filter(d=>d.file!=='launcher' && !omit.has(d.key)).map(d=>({
    ...d, file:d.file??'settings.ini', stored:d.values.map((_,i)=>settingText(d,i))
  }))
}
