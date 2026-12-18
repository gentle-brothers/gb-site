import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from '@/components/ui/toast'
import { ApiError } from '@/lib/api'
import { getPreference, putPreference } from './api'
import { disablePush, enablePush, readPush, sendTestPush } from './push'

const KEY = ['push']

export const usePush = () => useQuery({ queryKey: KEY, queryFn: readPush })

function usePushMutation<T>(mutationFn: (input: T) => Promise<void>, failed: string, done?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => {
      if (done) toast.add({ title: done })
    },
    onError: (error) => {
      const reason = error instanceof ApiError && error.status < 500 ? error.message : null
      toast.add({ title: reason ?? failed, priority: 'high' })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}

export const useEnablePush = () => usePushMutation(enablePush, '알림을 켜지 못했어요. 다시 눌러 주세요.')
export const useDisablePush = () => usePushMutation<void>(disablePush, '알림을 끄지 못했어요. 다시 눌러 주세요.')
export const useTestPush = () =>
  usePushMutation<void>(sendTestPush, '테스트 알림을 보내지 못했어요.', '테스트 알림을 보냈어요')

const PREFERENCE_KEY = ['push', 'preferences']

/** 공지·소식 알림 수신 설정. 바꾸면 바로 반영해 보여 주고 실패하면 되돌린다. */
export function usePreference() {
  return useQuery({ queryKey: PREFERENCE_KEY, queryFn: getPreference })
}

export function useSetPreference() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: putPreference,
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: PREFERENCE_KEY })
      const previous = queryClient.getQueryData(PREFERENCE_KEY)
      queryClient.setQueryData(PREFERENCE_KEY, next)
      return { previous }
    },
    onError: (_error, _next, context) => {
      queryClient.setQueryData(PREFERENCE_KEY, context?.previous)
      toast.add({ title: '설정을 저장하지 못했어요. 다시 눌러 주세요.', priority: 'high' })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: PREFERENCE_KEY }),
  })
}
