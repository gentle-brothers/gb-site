import { useState, type FormEvent } from 'react'
import {
  createVenueSchema,
  VENUE_RADIUS_DEFAULT,
  VENUE_RADIUS_MAX,
  VENUE_RADIUS_MIN,
  type VenueSummary,
} from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { FormCard } from '@/features/registration/FormCard'
import { cn } from '@/lib/utils'
import { AddressSearch, type PickedPlace } from './AddressSearch'
import { useCreateVenue, useUpdateVenue } from './hooks'
import { loadKakaoMaps } from './kakaoMap'
import { VenueMap } from './VenueMap'

type Errors = Partial<Record<'name' | 'address' | 'position' | 'radiusM', string>>
type Message = { kind: 'ok' | 'error'; text: string }

/** 장소 추가와 수정(ST-03). venue가 없으면 새 장소다. 장소를 바꿔 열 때는 key로 폼을 새로 만든다. */
export function VenueForm({
  venue,
  onSaved,
}: {
  venue: VenueSummary | null
  onSaved: (venue: VenueSummary) => void
}) {
  const create = useCreateVenue()
  const update = useUpdateVenue()
  const [name, setName] = useState(venue?.name ?? '')
  const [address, setAddress] = useState(venue?.address ?? '')
  const [position, setPosition] = useState(venue ? { lat: venue.lat, lng: venue.lng } : null)
  const [radius, setRadius] = useState(String(venue?.radiusM ?? VENUE_RADIUS_DEFAULT))
  const [errors, setErrors] = useState<Errors>({})
  const [message, setMessage] = useState<Message | null>(null)

  const pending = create.isPending || update.isPending
  const radiusNumber = radius === '' ? NaN : Number(radius)
  // 원 미리보기는 올바른 반경일 때만 따라 움직이고, 범위를 벗어나면 가까운 한계값으로 보여 준다.
  const previewRadius = Number.isFinite(radiusNumber)
    ? Math.min(Math.max(radiusNumber, VENUE_RADIUS_MIN), VENUE_RADIUS_MAX)
    : VENUE_RADIUS_DEFAULT

  const dirty =
    !venue ||
    name !== venue.name ||
    address !== venue.address ||
    position?.lat !== venue.lat ||
    position?.lng !== venue.lng ||
    radiusNumber !== venue.radiusM

  const clear = (key: keyof Errors) => {
    setErrors((current) => ({ ...current, [key]: undefined }))
    setMessage(null)
  }

  const pick = (place: PickedPlace) => {
    setPosition({ lat: place.lat, lng: place.lng })
    setAddress(place.address)
    // 이름을 아직 안 적었으면 검색한 이름으로 채워 준다.
    setName((current) => current || place.name)
    setErrors((current) => ({ ...current, address: undefined, position: undefined, name: undefined }))
    setMessage(null)
  }

  /** 핀을 옮기면 좌표에 맞는 주소로 바꿔 둔다. 주소를 못 찾으면 기존 주소를 그대로 둔다. */
  const move = (next: { lat: number; lng: number }) => {
    setPosition(next)
    clear('position')
    loadKakaoMaps()
      .then((kakao) =>
        new kakao.services.Geocoder().coord2Address(next.lng, next.lat, (result, status) => {
          if (status !== kakao.services.Status.OK || !result[0]) return
          const found = result[0].road_address?.address_name || result[0].address?.address_name
          if (found) {
            setAddress(found)
            clear('address')
          }
        }),
      )
      .catch(() => undefined)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const parsed = createVenueSchema.safeParse({
      name,
      address,
      lat: position?.lat,
      lng: position?.lng,
      radiusM: radius === '' ? NaN : Number(radius),
    })
    if (!parsed.success) {
      const next: Errors = {}
      for (const issue of parsed.error.issues) {
        const field = issue.path[0]
        const key = field === 'lat' || field === 'lng' ? 'position' : (field as keyof Errors)
        next[key] ??= issue.message
      }
      setErrors(next)
      return setMessage({ kind: 'error', text: '입력을 확인해 주세요.' })
    }
    setErrors({})
    const failed = () =>
      setMessage({ kind: 'error', text: '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.' })
    if (venue) {
      update.mutate(
        { id: venue.id, ...parsed.data },
        {
          onSuccess: (saved) => {
            setMessage({ kind: 'ok', text: '저장했어요.' })
            onSaved(saved)
          },
          onError: failed,
        },
      )
    } else {
      create.mutate(parsed.data, { onSuccess: onSaved, onError: failed })
    }
  }

  const setActive = (isActive: boolean) =>
    venue &&
    update.mutate(
      { id: venue.id, isActive },
      {
        onSuccess: (saved) => {
          setMessage({ kind: 'ok', text: isActive ? '다시 사용해요.' : '사용을 멈췄어요.' })
          onSaved(saved)
        },
        onError: () =>
          setMessage({ kind: 'error', text: '바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요.' }),
      },
    )

  return (
    <form id="venue-form" noValidate onSubmit={submit} className="flex flex-col gap-4">
      <FormCard title="위치">
        <AddressSearch onPick={pick} />
        <VenueMap position={position} radiusM={previewRadius} onMove={move} />
        {errors.position && <FieldError>{errors.position}</FieldError>}
        <p className="text-caption text-muted-foreground">
          핀을 끌거나 지도를 눌러서 정확한 입구 위치에 맞출 수 있어요. 파란 원이 입장이 허용되는 범위예요.
        </p>
        <div className="flex flex-col gap-0.5 border-t border-border pt-3">
          <span className="text-caption text-muted-foreground">선택한 주소</span>
          <span className={cn('text-label', address ? 'font-semibold' : 'font-normal text-muted-foreground')}>
            {address || '아직 고르지 않았어요'}
          </span>
          {errors.address && <FieldError>{errors.address}</FieldError>}
        </div>
      </FormCard>

      <FormCard title="장소 정보">
        <Field data-invalid={errors.name ? true : undefined}>
          <FieldLabel htmlFor="venue-name">장소 이름</FieldLabel>
          <Input
            id="venue-name"
            value={name}
            placeholder="예: 합주실"
            aria-invalid={errors.name ? true : undefined}
            onChange={(event) => {
              setName(event.target.value)
              clear('name')
            }}
          />
          {errors.name && <FieldError>{errors.name}</FieldError>}
        </Field>
        <Field data-invalid={errors.radiusM ? true : undefined}>
          <FieldLabel htmlFor="venue-radius">입장 반경</FieldLabel>
          <div className="flex items-center gap-2">
            <Input
              id="venue-radius"
              inputMode="numeric"
              value={radius}
              aria-invalid={errors.radiusM ? true : undefined}
              className="w-24 text-right"
              onChange={(event) => {
                if (!/^\d{0,4}$/.test(event.target.value)) return
                setRadius(event.target.value)
                clear('radiusM')
              }}
            />
            <span className="text-label font-normal">m</span>
          </div>
          <FieldDescription>
            {VENUE_RADIUS_MIN} ~ {VENUE_RADIUS_MAX}m. 이 거리 안에서만 입장 버튼이 켜져요. 기본은 {VENUE_RADIUS_DEFAULT}m예요.
          </FieldDescription>
          {errors.radiusM && <FieldError>{errors.radiusM}</FieldError>}
        </Field>
      </FormCard>

      {venue && (
        <FormCard title="사용 여부">
          <p className="text-caption text-muted-foreground">
            {venue.isActive
              ? `이 장소를 쓰는 일정 ${venue.eventCount}개는 그대로 남아요. 사용을 멈추면 새 일정을 만들 때 선택지에서만 빠져요.`
              : '지금은 사용을 멈춘 장소예요. 다시 사용하면 새 일정을 만들 때 선택지에 나와요.'}
          </p>
          <Button type="button" variant="outline" className="w-full" disabled={pending} onClick={() => setActive(!venue.isActive)}>
            {venue.isActive ? '사용 중지하기' : '다시 사용하기'}
          </Button>
        </FormCard>
      )}

      {message && (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={cn('text-label', message.kind === 'error' ? 'text-destructive' : 'text-highlight-text')}
        >
          {message.text}
        </p>
      )}

      <div className="hidden md:block">
        <Button type="submit" disabled={pending || !dirty}>
          저장하기
        </Button>
      </div>
      {/* 모바일은 하단 탭 바로 위에 고정해 한 손으로 누를 수 있게 한다. */}
      <div className="sticky bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] -mx-5 border-t border-border bg-background px-5 py-3 md:hidden">
        <Button type="submit" size="lg" className="w-full" disabled={pending || !dirty}>
          저장하기
        </Button>
      </div>
    </form>
  )
}
