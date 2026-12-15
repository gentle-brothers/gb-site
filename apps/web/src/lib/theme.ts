export type ThemePreference = 'system' | 'light' | 'dark'

const STORAGE_KEY = 'gb-theme'
const listeners = new Set<() => void>()

export function getThemePreference(): ThemePreference {
  const value = localStorage.getItem(STORAGE_KEY)
  return value === 'light' || value === 'dark' ? value : 'system'
}

/** 선택한 값에 맞춰 <html>의 dark 클래스를 켜고 끈다. */
export function applyTheme(preference: ThemePreference = getThemePreference()) {
  const dark =
    preference === 'dark' ||
    (preference === 'system' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
}

export function setThemePreference(preference: ThemePreference) {
  if (preference === 'system') localStorage.removeItem(STORAGE_KEY)
  else localStorage.setItem(STORAGE_KEY, preference)
  applyTheme(preference)
  listeners.forEach((notify) => notify())
}

export function subscribeTheme(notify: () => void) {
  listeners.add(notify)
  return () => listeners.delete(notify)
}

/** 시스템 설정이 바뀌면 "시스템 따르기"일 때 즉시 반영한다. */
export function watchSystemTheme() {
  const query = window.matchMedia('(prefers-color-scheme: dark)')
  const onChange = () => applyTheme()
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
