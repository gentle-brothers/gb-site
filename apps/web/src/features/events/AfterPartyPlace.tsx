import type { EventDetailDto } from '@gentle-brothers/shared'
import { toKstParts } from './labels'
import { PlaceLinks } from './PlaceLinks'

/** 장소 탭의 뒤풀이 구획. 시각, 이름과 주소 전체, 주소 복사, 카카오맵 */
export function AfterPartyPlace({ event }: { event: EventDetailDto }) {
  const party = event.afterParty
  if (!party) return null
  const { place } = party
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4">
      <h3 className="text-caption font-bold text-highlight-text">뒤풀이</h3>
      <div>
        <p className="text-body font-bold break-words">
          {toKstParts(party.startsAt).time}
          {place && ` · ${place.name}`}
        </p>
        <p className="text-caption font-normal break-words text-muted-foreground">
          {place ? place.address : '장소는 아직 정하지 않았어요.'}
        </p>
      </div>
      {place && <PlaceLinks {...place} />}
    </div>
  )
}
