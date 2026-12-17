import { useSyncExternalStore } from 'react'

const listeners = new Set<() => void>()

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** 브라우저에 기억하는 켜고 끄기 값 */
function useStoredFlag(key: string, fallback: boolean) {
  const read = () => {
    try {
      const stored = localStorage.getItem(key)
      return stored === null ? fallback : stored === '1'
    } catch {
      return fallback
    }
  }
  const value = useSyncExternalStore(subscribe, read, () => fallback)
  const set = (next: boolean) => {
    try {
      localStorage.setItem(key, next ? '1' : '0')
    } catch {
      // 저장소를 쓸 수 없어도 이번 화면에서는 동작하지 않을 뿐 문제는 없다.
    }
    listeners.forEach((listener) => listener())
  }
  return [value, set] as const
}

/** 운영진 PC의 왼쪽 메뉴를 접었는지 */
export const useSidebarCollapsed = () => useStoredFlag('gb-sidebar-collapsed', false)

/** 왼쪽 메뉴의 "관리" 하위 메뉴를 펼쳤는지 */
export const useManageMenuOpen = () => useStoredFlag('gb-sidebar-manage-open', true)
