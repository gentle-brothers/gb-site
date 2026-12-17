import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AuthProvider } from '@gentle-brothers/shared'
import { disablePush } from '@/features/notifications/push'
import { getAccounts, getMe, logout, unlinkAccount } from './api'

export const meQueryKey = ['me'] as const

export function useMe() {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: getMe,
    retry: false,
    staleTime: 60_000,
  })
}

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      // 알림을 끄지 못해도 로그아웃은 한다.
      await disablePush().catch(() => undefined)
      await logout()
    },
    onSuccess: () => queryClient.clear(),
  })
}

export const accountsQueryKey = ['accounts'] as const

export function useAccounts() {
  return useQuery({ queryKey: accountsQueryKey, queryFn: getAccounts })
}

export function useUnlinkAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (provider: AuthProvider) => unlinkAccount(provider),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: accountsQueryKey }),
  })
}
