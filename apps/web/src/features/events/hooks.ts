import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { EventInput } from '@gentle-brothers/shared'
import {
  castVote,
  createEvent,
  createEvents,
  deleteEvent,
  getEvent,
  getEventFormOptions,
  getEvents,
  getVoteRoster,
  updateEvent,
  putAfterPartyResponse,
} from './api'

const eventsKey = ['events'] as const

export const useEventFormOptions = () =>
  useQuery({ queryKey: [...eventsKey, 'form-options'], queryFn: getEventFormOptions, retry: false })

export const useEvents = (from: string, to: string) =>
  useQuery({ queryKey: [...eventsKey, 'list', from, to], queryFn: () => getEvents(from, to) })

export const useEvent = (id: string | undefined) =>
  useQuery({
    queryKey: [...eventsKey, 'detail', id],
    queryFn: () => getEvent(id!),
    enabled: Boolean(id),
    retry: false,
  })

function useInvalidateEvents() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: eventsKey })
}

export function useSaveEvent(id: string | undefined) {
  const invalidate = useInvalidateEvents()
  return useMutation({
    mutationFn: (body: EventInput) => (id ? updateEvent(id, body) : createEvent(body)),
    onSuccess: invalidate,
  })
}

export function useCreateEvents() {
  const invalidate = useInvalidateEvents()
  return useMutation({ mutationFn: createEvents, onSuccess: invalidate })
}

export function useDeleteEvent() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deleteEvent,
    // 지운 일정의 상세는 다시 받지 않고(404) 버린다. 목록만 새로 받는다.
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: [...eventsKey, 'detail', id] })
      return queryClient.invalidateQueries({ queryKey: [...eventsKey, 'list'] })
    },
  })
}

export const useVoteRoster = (id: string) =>
  useQuery({ queryKey: [...eventsKey, 'votes', id], queryFn: () => getVoteRoster(id) })

/** 투표하면 목록, 상세, 명단의 숫자를 모두 새로 받는다. */
export function useAfterPartyResponse() {
  const invalidate = useInvalidateEvents()
  return useMutation({ mutationFn: putAfterPartyResponse, onSettled: invalidate })
}

export function useVote() {
  const invalidate = useInvalidateEvents()
  return useMutation({ mutationFn: castVote, onSettled: invalidate })
}
