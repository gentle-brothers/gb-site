/**
 * 카카오맵 JavaScript SDK 로더와 쓰는 만큼만 적은 타입.
 * 키는 `VITE_KAKAO_MAP_JS_KEY`(브라우저에 노출되는 값이라 카카오 콘솔의 도메인 제한으로 보호한다).
 * 주소 검색은 SDK의 services 라이브러리(Places, Geocoder)를 쓴다.
 */

interface LatLng {
  getLat(): number
  getLng(): number
}
interface KakaoMap {
  setCenter(position: LatLng): void
  getLevel(): number
  setLevel(level: number): void
  relayout(): void
}
interface Marker {
  setPosition(position: LatLng): void
  getPosition(): LatLng
  setMap(map: KakaoMap | null): void
}
interface Circle {
  setPosition(position: LatLng): void
  setRadius(radius: number): void
  setMap(map: KakaoMap | null): void
}
export interface PlaceResult {
  place_name: string
  address_name: string
  road_address_name: string
  x: string
  y: string
}
interface Maps {
  load(callback: () => void): void
  LatLng: new (lat: number, lng: number) => LatLng
  Map: new (container: HTMLElement, options: { center: LatLng; level: number; draggable?: boolean }) => KakaoMap
  Marker: new (options: { position: LatLng; draggable?: boolean; map?: KakaoMap }) => Marker
  Circle: new (options: {
    center: LatLng
    radius: number
    strokeWeight: number
    strokeColor: string
    strokeOpacity: number
    fillColor: string
    fillOpacity: number
    map?: KakaoMap
  }) => Circle
  event: {
    addListener(target: unknown, type: string, handler: (event: { latLng: LatLng }) => void): void
  }
  services: {
    Status: { OK: string; ZERO_RESULT: string }
    Places: new () => {
      keywordSearch(
        keyword: string,
        callback: (data: PlaceResult[], status: string) => void,
        options?: { size?: number },
      ): void
    }
    Geocoder: new () => {
      coord2Address(
        lng: number,
        lat: number,
        callback: (
          result: { address?: { address_name: string }; road_address?: { address_name: string } | null }[],
          status: string,
        ) => void,
      ): void
    }
  }
}

declare global {
  interface Window {
    kakao?: { maps: Maps }
  }
}

export type KakaoMaps = Maps

export const hasKakaoMapKey = Boolean(import.meta.env.VITE_KAKAO_MAP_JS_KEY)

let loading: Promise<Maps> | null = null

/** SDK를 한 번만 불러온다. 실패하면 다음 호출에서 다시 시도할 수 있게 비워 둔다. */
export function loadKakaoMaps(): Promise<Maps> {
  if (loading) return loading
  const key = import.meta.env.VITE_KAKAO_MAP_JS_KEY
  if (!key) return Promise.reject(new Error('KAKAO_MAP_KEY_MISSING'))

  loading = new Promise<Maps>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&libraries=services&autoload=false`
    script.async = true
    script.onload = () => {
      if (!window.kakao) return reject(new Error('KAKAO_MAP_LOAD_FAILED'))
      window.kakao.maps.load(() => resolve(window.kakao!.maps))
    }
    script.onerror = () => reject(new Error('KAKAO_MAP_LOAD_FAILED'))
    document.head.appendChild(script)
  }).catch((error: unknown) => {
    loading = null
    document.querySelectorAll('script[src*="dapi.kakao.com"]').forEach((el) => el.remove())
    throw error
  })
  return loading
}
