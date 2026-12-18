import { useState } from 'react'
import { Button } from '@/components/ui/button'

/** 장소의 주소 복사와 카카오맵으로 열기 */
export function PlaceLinks({ name, address, lat, lng }: { name: string; address: string; lat: number; lng: number }) {
  const [copied, setCopied] = useState<'ok' | 'error' | null>(null)
  // 링크 형식이 '이름,위도,경도'라 이름의 쉼표는 뺀다.
  const mapUrl = `https://map.kakao.com/link/map/${encodeURIComponent(name.replaceAll(',', ' '))},${lat},${lng}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address)
      setCopied('ok')
    } catch {
      setCopied('error')
    }
  }

  return (
    <div className="flex flex-col gap-2">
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
    </div>
  )
}
