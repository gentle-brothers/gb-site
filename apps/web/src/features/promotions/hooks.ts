import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getPromotions, postPromotion } from './api'

export const usePromotions = () => useQuery({ queryKey: ['promotions'], queryFn: getPromotions })

export function useDecidePromotion() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: postPromotion,
    // 다른 운영진이 먼저 처리한 경우에도 목록을 새로 받는다.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['members'] })
      return queryClient.invalidateQueries({ queryKey: ['promotions'] })
    },
  })
}
