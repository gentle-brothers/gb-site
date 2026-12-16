import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { UpdateVenueRequest } from '@gentle-brothers/shared'
import { createVenue, getVenues, updateVenue } from './api'

export const venuesQueryKey = ['venues'] as const

export const useVenues = () => useQuery({ queryKey: venuesQueryKey, queryFn: getVenues })

function useInvalidateVenues() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: venuesQueryKey })
}

export function useCreateVenue() {
  const invalidate = useInvalidateVenues()
  return useMutation({ mutationFn: createVenue, onSuccess: invalidate })
}

export function useUpdateVenue() {
  const invalidate = useInvalidateVenues()
  return useMutation({
    mutationFn: ({ id, ...changes }: UpdateVenueRequest & { id: string }) =>
      updateVenue(id, changes),
    onSuccess: invalidate,
  })
}
