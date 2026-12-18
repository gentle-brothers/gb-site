import { useMemo } from 'react'
import type { EventDetailDto } from '@gentle-brothers/shared'
import { VenueMap } from '@/features/venues/VenueMap'
import { PlaceLinks } from './PlaceLinks'

/** 장소의 주소 복사, 카카오맵으로 열기, 지도 */
export function VenueActions({ venue }: { venue: EventDetailDto['venue'] }) {
  const position = useMemo(() => ({ lat: venue.lat, lng: venue.lng }), [venue.lat, venue.lng])
  return (
    <div className="flex flex-col gap-3">
      <PlaceLinks {...venue} />
      <VenueMap position={position} radiusM={venue.radiusM} />
    </div>
  )
}
