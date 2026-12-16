import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ConcertDto, ConcertInput, PieceInput, PieceOrderInput } from '@gentle-brothers/shared'
import {
  addPiece,
  createConcert,
  getConcerts,
  removePiece,
  reorderPieces,
  updateConcert,
  updatePiece,
} from './api'

const concertsKey = ['concerts'] as const

export const useConcerts = () => useQuery({ queryKey: concertsKey, queryFn: getConcerts })

/** 공연이나 곡이 바뀌면 일정 화면의 연습곡 선택지도 다시 받는다. */
function useConcertMutation<T, R>(mutationFn: (input: T) => Promise<R>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: concertsKey }),
        queryClient.invalidateQueries({ queryKey: ['events'] }),
      ]),
  })
}

export const useSaveConcert = (id: string | undefined) =>
  useConcertMutation((body: ConcertInput) => (id ? updateConcert(id, body) : createConcert(body)))

export const useSavePiece = (concertId: string) =>
  useConcertMutation(({ pieceId, ...body }: PieceInput & { pieceId?: string }) =>
    pieceId ? updatePiece(concertId, pieceId, body) : addPiece(concertId, body),
  )

export const useRemovePiece = (concertId: string) =>
  useConcertMutation((pieceId: string) => removePiece(concertId, pieceId))

/** 놓은 자리에 바로 보이도록 먼저 바꾸고, 실패하면 되돌린다. */
export function useReorderPieces(concertId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (pieces: PieceOrderInput['pieces']) => reorderPieces(concertId, pieces),
    onMutate: async (order) => {
      await queryClient.cancelQueries({ queryKey: concertsKey })
      const previous = queryClient.getQueryData<ConcertDto[]>(concertsKey)
      queryClient.setQueryData<ConcertDto[]>(concertsKey, (concerts) =>
        concerts?.map((concert) =>
          concert.id === concertId
            ? {
                ...concert,
                pieces: order.map(({ id, half }) => ({
                  ...concert.pieces.find((piece) => piece.id === id)!,
                  half,
                })),
              }
            : concert,
        ),
      )
      return { previous }
    },
    onError: (_error, _order, context) =>
      queryClient.setQueryData(concertsKey, context?.previous),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: concertsKey }),
        queryClient.invalidateQueries({ queryKey: ['events'] }),
      ]),
  })
}
