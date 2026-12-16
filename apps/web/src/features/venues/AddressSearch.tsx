import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { FieldError, FieldLabel, Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { loadKakaoMaps } from './kakaoMap'

export interface PickedPlace {
  name: string
  address: string
  lat: number
  lng: number
}

/** 주소나 건물 이름으로 검색해 결과 한 곳을 고른다. (카카오 장소 검색: 주소와 건물 이름 모두 찾는다) */
export function AddressSearch({ onPick }: { onPick: (place: PickedPlace) => void }) {
  const [keyword, setKeyword] = useState('')
  const [results, setResults] = useState<PickedPlace[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [searching, setSearching] = useState(false)

  const search = async () => {
    const text = keyword.trim()
    if (!text) return setError('검색할 주소나 건물 이름을 입력해 주세요')
    setError(null)
    setSearching(true)
    try {
      const kakao = await loadKakaoMaps()
      new kakao.services.Places().keywordSearch(
        text,
        (data, status) => {
          setSearching(false)
          if (status === kakao.services.Status.OK) {
            setResults(
              data.map((place) => ({
                name: place.place_name,
                address: place.road_address_name || place.address_name,
                lat: Number(place.y),
                lng: Number(place.x),
              })),
            )
          } else if (status === kakao.services.Status.ZERO_RESULT) {
            setResults([])
          } else {
            setError('검색하지 못했어요. 잠시 뒤 다시 시도해 주세요')
          }
        },
        { size: 5 },
      )
    } catch {
      setSearching(false)
      setError('지도를 불러오지 못해 검색할 수 없어요')
    }
  }

  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor="venue-address-search">주소 검색</FieldLabel>
      <div role="search" className="flex gap-2">
        <Input
          id="venue-address-search"
          value={keyword}
          placeholder="주소나 건물 이름"
          enterKeyHint="search"
          onChange={(event) => setKeyword(event.target.value)}
          onKeyDown={(event) => {
            // 엔터는 검색으로만 쓰고 폼 저장으로 넘기지 않는다.
            if (event.key === 'Enter') {
              event.preventDefault()
              void search()
            }
          }}
        />
        <Button type="button" variant="outline" disabled={searching} onClick={() => void search()}>
          검색하기
        </Button>
      </div>
      {error && <FieldError>{error}</FieldError>}
      {results && results.length === 0 && (
        <p className="text-caption text-muted-foreground">
          검색 결과가 없어요. 도로명 주소나 건물 이름으로 다시 찾아 보세요.
        </p>
      )}
      {results && results.length > 0 && (
        <ul className="border border-border">
          {results.map((place, index) => (
            <li key={`${place.lat},${place.lng},${index}`} className={index > 0 ? 'border-t border-border' : ''}>
              <button
                type="button"
                className="flex min-h-14 w-full flex-col items-start justify-center gap-0.5 bg-card px-3 py-2 text-left hover:bg-muted"
                onClick={() => {
                  onPick(place)
                  setResults(null)
                }}
              >
                <span className="text-label font-semibold">{place.name}</span>
                <span className="text-caption font-normal text-muted-foreground">{place.address}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Field>
  )
}
