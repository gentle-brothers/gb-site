import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MemberStatus } from '@gentle-brothers/shared'
import { meQueryKey } from '@/features/auth/hooks'
import { getMySignup, submitSignup } from './api'

export const signupQueryKey = ['signup'] as const

/** 승인 대기 중인 신청자만 부른다. enabled로 다른 단원의 불필요한 요청을 막는다. */
export function useMySignup(status: MemberStatus | undefined) {
  return useQuery({
    queryKey: signupQueryKey,
    queryFn: getMySignup,
    enabled: status === MemberStatus.PENDING,
    retry: false,
  })
}

export function useSubmitSignup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: submitSignup,
    onSuccess: (data) => queryClient.setQueryData(signupQueryKey, data),
  })
}

/** "승인 상태 확인하기": 내 정보를 다시 불러온다. 승인됐으면 status가 바뀌어 화면이 넘어간다. */
export function useRefreshApproval() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: meQueryKey }),
      queryClient.invalidateQueries({ queryKey: signupQueryKey }),
    ])
}
