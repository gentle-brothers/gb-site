import type { PromotionListDto } from '@gentle-brothers/shared'
import { api } from '@/lib/api'

export const getPromotions = () => api<PromotionListDto>('/promotions')

export const postPromotion = ({ id, action }: { id: string; action: 'approve' | 'defer' }) =>
  api<void>(`/promotions/${id}/${action}`, { method: 'POST' })
