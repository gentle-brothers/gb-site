import type { EventDetailDto } from '@gentle-brothers/shared'
import { FormCard } from '@/features/registration/FormCard'
import { AfterPartyPlace } from './AfterPartyPlace'
import { formatEventTime } from './labels'
import { VenueActions } from './VenueActions'

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 border-t border-border py-2.5">
      <dt className="w-14 shrink-0 text-caption text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-label">{children}</dd>
    </div>
  )
}

/** 일시와 장소. 모임 구획과, 뒤풀이가 있으면 뒤풀이 구획 */
export function PlaceCard({ event }: { event: EventDetailDto }) {
  return (
    <FormCard title="일시와 장소">
      <div className="flex flex-col gap-3">
        {event.afterParty && <h3 className="text-caption font-bold text-highlight-text">모임</h3>}
        <dl className="-mt-3">
          <Row label="일시">{formatEventTime(event)}</Row>
          <Row label="장소">
            {event.venue.name}
            <span className="block text-caption font-normal text-muted-foreground">{event.venue.address}</span>
          </Row>
          <Row label="대상">{event.targetScope === 'ALL' ? '전체 단원' : event.parts.map((p) => p.name).join(', ')}</Row>
          {event.countsAttendance && <Row label="출석">출석 점수에 반영해요</Row>}
        </dl>
        <VenueActions venue={event.venue} />
      </div>
      <AfterPartyPlace event={event} />
    </FormCard>
  )
}
