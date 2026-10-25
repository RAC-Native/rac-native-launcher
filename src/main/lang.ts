// The main process's texts (errors, dialogs) in the launcher's language.
import { translate, type Key } from '@shared/i18n'
import * as store from './store'

export function tr(key: Key, vars?: Record<string, string | number>): string {
  return translate(store.prefs().lang, key, vars)
}
