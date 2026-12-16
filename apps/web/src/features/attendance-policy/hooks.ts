import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AttendancePolicyInput } from '@gentle-brothers/shared'
import { getAttendancePolicy, saveAttendancePolicy } from './api'

const policyKey = ['attendance-policy'] as const

export const useAttendancePolicy = () =>
  useQuery({ queryKey: policyKey, queryFn: getAttendancePolicy })

/** 저장한 규칙이 곧 현재 규칙이므로 응답으로 바로 바꾼다. */
export function useSaveAttendancePolicy() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: AttendancePolicyInput) => saveAttendancePolicy(body),
    onSuccess: (policy) => queryClient.setQueryData(policyKey, policy),
  })
}
