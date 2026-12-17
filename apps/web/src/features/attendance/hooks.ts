import { useCallback, useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CheckLocationInput } from '@gentle-brothers/shared'
import {
  getAttendanceRecord,
  getAttendanceRequests,
  getEventAttendance,
  getMyAttendance,
  postAttendanceDecision,
  postAttendanceRequest,
  postCheck,
  putAttendance,
} from './api'

/** 입장, 퇴장. 결과와 상관없이 일정의 내 기록을 새로 받는다. */
export function useCheck() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: postCheck,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['attendance'] })
      return queryClient.invalidateQueries({ queryKey: ['events'] })
    },
  })
}

/** 임시 출석 신청 */
export function useAttendanceRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: postAttendanceRequest,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['attendance'] })
      return queryClient.invalidateQueries({ queryKey: ['events'] })
    },
  })
}

/** 임시 출석 승인 목록. 운영진과 파트장만 부를 수 있다. */
export const useAttendanceRequests = (enabled = true) =>
  useQuery({ queryKey: ['attendance', 'requests'], queryFn: getAttendanceRequests, enabled, refetchInterval: 60_000 })

export function useDecideRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: postAttendanceDecision,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['events'] })
      return queryClient.invalidateQueries({ queryKey: ['attendance'] })
    },
  })
}

/** 운영진이 고칠 단원 한 명의 출석. 고친 값이 덮이지 않게 열 때만 받는다. */
export const useAttendanceRecord = (eventId: string, memberId: string) =>
  useQuery({
    queryKey: ['attendance', 'record', eventId, memberId],
    queryFn: () => getAttendanceRecord(eventId, memberId),
    gcTime: 0,
  })

export function useSaveAttendance() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: putAttendance,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['events'] })
      return queryClient.invalidateQueries({ queryKey: ['attendance'] })
    },
  })
}

/** 내 출석 기록. year가 없으면 올해 */
export const useMyAttendance = (year?: number, enabled = true) =>
  useQuery({ queryKey: ['attendance', 'me', year ?? 'current'], queryFn: () => getMyAttendance(year), enabled })

/** 모임별 출석 현황. 입장이 들어오는 동안 보고 있도록 1분마다 다시 받는다. */
export const useEventAttendance = (eventId: string) =>
  useQuery({
    queryKey: ['attendance', 'event', eventId],
    queryFn: () => getEventAttendance(eventId),
    refetchInterval: 60_000,
  })

export type LocationState =
  | { kind: 'locating' }
  | { kind: 'ok'; position: CheckLocationInput }
  /** 권한이 없거나 위치를 얻지 못했다 */
  | { kind: 'unavailable'; denied?: boolean }

/** 현재 위치. enabled일 때만 묻는다(입장할 수 있는 시간에만 위치를 확인한다). */
export function useLocation(enabled: boolean) {
  const [state, setState] = useState<LocationState>({ kind: 'locating' })

  const refresh = useCallback(() => {
    if (!navigator.geolocation) return setState({ kind: 'unavailable' })
    setState({ kind: 'locating' })
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        setState({ kind: 'ok', position: { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy } }),
      (error) => setState({ kind: 'unavailable', denied: error.code === error.PERMISSION_DENIED }),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
    )
  }, [])

  useEffect(() => {
    if (enabled) refresh()
  }, [enabled, refresh])

  return { state, refresh }
}

/** 버튼이 열리고 닫히는 시각을 놓치지 않도록 주기적으로 갱신하는 현재 시각 */
export function useNow(intervalMs = 15_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])
  return now
}
