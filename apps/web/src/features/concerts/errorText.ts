import { ApiError } from '@/lib/api'

/** 서버가 거절한 이유는 문구를 그대로 보여 준다. */
export const errorText = (error: unknown) =>
  error instanceof ApiError && error.status < 500
    ? error.message
    : '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
