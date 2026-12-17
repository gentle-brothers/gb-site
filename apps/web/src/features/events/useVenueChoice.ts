import { useState } from 'react'
import type { EventVenueRequest } from '@gentle-brothers/shared'
import { createEventVenue } from './api'

/** 직접 입력한 장소. id는 저장한 뒤에 생긴다. */
export type VenueDraft = EventVenueRequest & { id?: string }

/** 아직 저장하지 않은 장소로 입력 검증을 통과시키는 자리 값. 서버에는 보내지 않는다. */
const PENDING_ID = '00000000-0000-7000-8000-000000000000'

/**
 * 일정의 장소: 목록에서 고르거나 직접 입력한다.
 * 입력한 장소는 일정을 저장할 때 만들어, 입력만 하고 그만두면 남지 않는다.
 */
export function useVenueChoice(initialId: string | (() => string)) {
  const [venueId, setVenueId] = useState(initialId)
  const [draft, setDraft] = useState<VenueDraft | null>(null)

  const resolve = async () => {
    if (!draft) return venueId
    if (draft.id) return draft.id
    const { id } = await createEventVenue(draft)
    // 일정 저장이 실패해 다시 눌러도 장소를 또 만들지 않는다.
    setDraft({ ...draft, id })
    return id
  }

  return { venueId, setVenueId, draft, setDraft, forValidation: draft ? PENDING_ID : venueId, resolve }
}

export type VenueChoice = ReturnType<typeof useVenueChoice>
