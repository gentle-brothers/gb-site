import { useEffect, useSyncExternalStore } from 'react'
import {
  applyTheme,
  getThemePreference,
  setThemePreference,
  subscribeTheme,
  watchSystemTheme,
} from '@/lib/theme'

export function useTheme() {
  const preference = useSyncExternalStore(
    subscribeTheme,
    getThemePreference,
    () => 'system' as const,
  )
  return { preference, setPreference: setThemePreference }
}

/** 앱 최상단에서 한 번 호출한다. */
export function useThemeSync() {
  useEffect(() => {
    applyTheme()
    return watchSystemTheme()
  }, [])
}
