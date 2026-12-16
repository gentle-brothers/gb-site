import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { loadKakaoMaps, type KakaoMaps } from './kakaoMap'

/** 좌표가 없을 때 지도를 여는 곳(서울시청). 핀은 표시하지 않는다. */
const DEFAULT_CENTER = { lat: 37.5665, lng: 126.978 }

/** 반경에 맞춰 원이 한눈에 들어오는 지도 확대 수준(숫자가 클수록 멀리 보인다). */
const levelFor = (radiusM: number) =>
  radiusM <= 300 ? 3 : radiusM <= 700 ? 4 : radiusM <= 1500 ? 5 : 6

/** 테마 토큰(CSS 변수) 값을 읽는다. 지도 도형의 색도 토큰만 쓴다. */
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

interface Position {
  lat: number
  lng: number
}

/**
 * 장소 위치 지도. 핀을 끌거나 지도를 눌러 위치를 맞추고, 파란 원으로 입장 반경을 미리 본다.
 * 지도 객체는 한 번만 만들고 값이 바뀔 때 핀과 원만 옮긴다.
 */
export function VenueMap({
  position,
  radiusM,
  onMove,
}: {
  position: Position | null
  radiusM: number
  /** 없으면 보기 전용이다. 핀을 옮기거나 지도를 끌 수 없어 화면 스크롤을 가로채지 않는다. */
  onMove?: (position: Position) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const maps = useRef<KakaoMaps | null>(null)
  const map = useRef<{
    map: InstanceType<KakaoMaps['Map']>
    marker: InstanceType<KakaoMaps['Marker']> | null
    circle: InstanceType<KakaoMaps['Circle']> | null
  } | null>(null)
  const onMoveRef = useRef(onMove)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    onMoveRef.current = onMove
  })

  // 지도 만들기: 열 때 한 번
  useEffect(() => {
    let canceled = false
    loadKakaoMaps()
      .then((kakao) => {
        if (canceled || !box.current) return
        maps.current = kakao
        const start = position ?? DEFAULT_CENTER
        const created = new kakao.Map(box.current, {
          center: new kakao.LatLng(start.lat, start.lng),
          level: levelFor(radiusM),
          draggable: Boolean(onMoveRef.current),
        })
        map.current = { map: created, marker: null, circle: null }
        kakao.event.addListener(created, 'click', (event) => {
          onMoveRef.current?.({ lat: event.latLng.getLat(), lng: event.latLng.getLng() })
        })
        setStatus('ready')
      })
      .catch(() => !canceled && setStatus('error'))
    return () => {
      canceled = true
      map.current = null
    }
    // 지도는 처음 한 번만 만든다. 위치와 반경은 아래 effect가 반영한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt])

  // 핀과 원 반영
  useEffect(() => {
    const kakao = maps.current
    const current = map.current
    if (status !== 'ready' || !kakao || !current) return
    if (!position) {
      current.marker?.setMap(null)
      current.circle?.setMap(null)
      current.marker = null
      current.circle = null
      return
    }
    const latLng = new kakao.LatLng(position.lat, position.lng)
    if (!current.marker) {
      current.marker = new kakao.Marker({ position: latLng, draggable: Boolean(onMoveRef.current), map: current.map })
      kakao.event.addListener(current.marker, 'dragend', () => {
        const dropped = current.marker!.getPosition()
        onMoveRef.current?.({ lat: dropped.getLat(), lng: dropped.getLng() })
      })
      current.circle = new kakao.Circle({
        center: latLng,
        radius: radiusM,
        strokeWeight: 2,
        strokeColor: token('--highlight'),
        strokeOpacity: 1,
        fillColor: token('--highlight'),
        fillOpacity: 0.18,
        map: current.map,
      })
    }
    current.marker.setPosition(latLng)
    current.circle!.setPosition(latLng)
    current.circle!.setRadius(radiusM)
    current.map.setCenter(latLng)
  }, [status, position, radiusM])

  // 반경이 바뀌면 원이 화면에 들어오도록 확대 수준을 맞춘다.
  useEffect(() => {
    if (status === 'ready') map.current?.map.setLevel(levelFor(radiusM))
  }, [status, radiusM])

  const zoom = (delta: number) => {
    const current = map.current?.map
    if (current) current.setLevel(current.getLevel() + delta)
  }

  return (
    <div className="relative h-60 overflow-hidden border border-border bg-muted md:h-80">
      <div ref={box} className="size-full" aria-label="장소 위치 지도" />
      {status === 'ready' && !position && (
        <p className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 px-4 text-center text-label font-normal text-foreground">
          <span className="bg-background/90 px-2 py-1">주소를 검색하면 지도에 표시돼요</span>
        </p>
      )}
      {status === 'ready' && (
        <div className="absolute top-2 right-2 flex flex-col border border-input bg-card">
          <Button type="button" variant="ghost" size="icon" aria-label="확대" onClick={() => zoom(-1)}>
            +
          </Button>
          <Button type="button" variant="ghost" size="icon" aria-label="축소" onClick={() => zoom(1)}>
            −
          </Button>
        </div>
      )}
      {status === 'loading' && (
        <p className="absolute inset-0 flex items-center justify-center text-label font-normal text-muted-foreground">
          지도를 불러오는 중이에요
        </p>
      )}
      {status === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-4 text-center">
          <p role="alert" className="text-label font-normal text-destructive">
            지도를 불러오지 못했어요.{onMove && ' 주소 검색도 지도가 있어야 쓸 수 있어요.'}
          </p>
          <Button type="button" variant="outline" onClick={() => {
              setStatus('loading')
              setAttempt((n) => n + 1)
            }}>
            다시 불러오기
          </Button>
        </div>
      )}
    </div>
  )
}
