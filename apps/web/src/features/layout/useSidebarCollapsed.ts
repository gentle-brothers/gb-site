import { useSyncExternalStore } from 'react'

const KEY = 'gb-sidebar-collapsed'
const listeners = new Set<() => void>()

const read = () => {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** 운영진 PC의 왼쪽 메뉴를 접었는지. 선택은 브라우저에 기억한다. */
export function useSidebarCollapsed() {
  const collapsed = useSyncExternalStore(subscribe, read, () => false)
  const setCollapsed = (value: boolean) => {
    try {
      localStorage.setItem(KEY, value ? '1' : '0')
    } catch {
      // 저장소를 쓸 수 없어도 이번 화면에서는 동작하지 않을 뿐 문제는 없다.
    }
    listeners.forEach((listener) => listener())
  }
  return [collapsed, setCollapsed] as const
}
