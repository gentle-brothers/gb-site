import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getInvites, inviteMany, inviteMember, issueInvite, issueMissingInvites } from './api'

export const invitesQueryKey = ['invites'] as const

/** 남은 시간과 만료가 따라가도록 1분마다 다시 읽는다. */
export const useInvites = () => useQuery({ queryKey: invitesQueryKey, queryFn: getInvites, refetchInterval: 60_000 })

function useInvalidate() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: invitesQueryKey })
}

export function useInviteMember() {
  return useMutation({ mutationFn: inviteMember, onSuccess: useInvalidate() })
}
export function useInviteMany() {
  return useMutation({ mutationFn: inviteMany, onSuccess: useInvalidate() })
}
export function useIssueInvite() {
  return useMutation({ mutationFn: issueInvite, onSuccess: useInvalidate() })
}
export function useIssueMissing() {
  return useMutation({ mutationFn: issueMissingInvites, onSuccess: useInvalidate() })
}
