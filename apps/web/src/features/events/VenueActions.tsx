import { useMemo, useState } from 'react'
import type { EventDetailDto } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { VenueMap } from '@/features/venues/VenueMap'

/** 장소의 지도, 주소 복사, 카카오맵으로 열기 */
export function VenueActions({ venue }: { venue: EventDetailDto['venue'] }) {
  const [copied, setCopied] = useState<'ok' | 'error' | null>(null)
  const position = useMemo(() => ({ lat: venue.lat, lng: venue.lng }), [venue.lat, venue.lng])
  // 링크 형식이 '이름,위도,경도'라 이름의 쉼표는 뺀다.
  const mapUrl = `https://map.kakao.com/link/map/${encodeURIComponent(venue.name.replaceAll(',', ' '))},${venue.lat},${venue.lng}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(venue.address)
      setCopied('ok')
    } catch {
      setCopied('error')
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" onClick={copy}>
          주소 복사하기
        </Button>
        <Button variant="outline" nativeButton={false} render={<a href={mapUrl} target="_blank" rel="noreferrer" />}>
          카카오맵에서 열기
        </Button>
      </div>
      {copied && (
        <p role="status" className={copied === 'ok' ? 'text-label font-normal' : 'text-label text-destructive'}>
          {copied === 'ok' ? '주소를 복사했어요.' : '복사하지 못했어요. 주소를 길게 눌러 복사해 주세요.'}
        </p>
      )}
      <VenueMap position={position} radiusM={venue.radiusM} />
    </div>
  )
}
