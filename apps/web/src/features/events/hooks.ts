import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { EventInput } from '@gentle-brothers/shared'
import {
  cancelEvent,
  createEvent,
  createEvents,
  getEvent,
  getEventFormOptions,
  getUpcomingEvents,
  updateEvent,
} from './api'

const eventsKey = ['events'] as const

export const useEventFormOptions = () =>
  useQuery({ queryKey: [...eventsKey, 'form-options'], queryFn: getEventFormOptions, retry: false })

export const useUpcomingEvents = (enabled: boolean) =>
  useQuery({ queryKey: [...eventsKey, 'upcoming'], queryFn: getUpcomingEvents, enabled })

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

export function useCancelEvent() {
  const invalidate = useInvalidateEvents()
  return useMutation({ mutationFn: cancelEvent, onSuccess: invalidate })
}
