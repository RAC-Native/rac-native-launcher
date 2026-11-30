// The layout for small and touch screens (phones and tablets held sideways): the library as a list of chapters beside
// the chosen one, with big buttons, instead of the desktop's route of planets.
import { useSyncExternalStore } from 'react'

const QUERY = '(max-height: 600px), (pointer: coarse)'

export function useCompact(): boolean {
  return useSyncExternalStore(
    (f) => {
      const m = window.matchMedia(QUERY)
      m.addEventListener('change', f)
      return () => m.removeEventListener('change', f)
    },
    () => window.matchMedia(QUERY).matches
  )
}
