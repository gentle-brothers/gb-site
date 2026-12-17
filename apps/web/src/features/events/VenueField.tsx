import { useState } from 'react'
import { eventVenueSchema, VENUE_RADIUS_DEFAULT, VENUE_RADIUS_MAX, VENUE_RADIUS_MIN } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { AddressSearch } from '@/features/venues/AddressSearch'
import { VenueMap } from '@/features/venues/VenueMap'
import type { VenueChoice, VenueDraft } from './useVenueChoice'

const link = 'min-h-11 self-start text-label font-bold text-highlight-text'

/** 일정의 장소 칸 */
export function VenueField({
  options,
  choice,
  canKeep,
  error,
  onChange,
}: {
  options: { value: string; label: string }[]
  choice: VenueChoice
  /** 장소 목록에 남길 수 있는지(운영진) */
  canKeep: boolean
  error?: string
  onChange: () => void
}) {
  const [entering, setEntering] = useState(false)
  const { venueId, setVenueId, draft, setDraft } = choice

  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel>장소</FieldLabel>
      {draft ? (
        <>
          <p className="flex min-h-11 items-center justify-between gap-2 border border-input bg-card px-3 text-body">
            {draft.name}
            {!draft.keep && (
              <span className="border border-highlight px-1.5 text-caption font-bold text-highlight-text">일회성</span>
            )}
          </p>
          <FieldDescription>
            {draft.address} · 반경 {draft.radiusM}m
          </FieldDescription>
          <button
            type="button"
            className={link}
            onClick={() => {
              setDraft(null)
              onChange()
            }}
          >
            장소 바꾸기
          </button>
        </>
      ) : (
        <>
          <Select
            value={venueId || null}
            items={options}
            onValueChange={(value) => {
              setVenueId(value ?? '')
              onChange()
            }}
          >
            <SelectTrigger aria-label="장소" aria-invalid={error ? true : undefined} className="w-full data-[size=default]:h-11">
              <SelectValue placeholder="장소를 골라 주세요" />
            </SelectTrigger>
            <SelectContent>
              {options.map((venue) => (
                <SelectItem key={venue.value} value={venue.value}>
                  {venue.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <button type="button" className={link} onClick={() => setEntering(true)}>
            + 새 장소 입력
          </button>
        </>
      )}
      {error && <FieldError>{error}</FieldError>}
      {entering && (
        <NewVenueDialog
          canKeep={canKeep}
          onClose={() => setEntering(false)}
          onUse={(next) => {
            setDraft(next)
            setEntering(false)
            onChange()
          }}
        />
      )}
    </Field>
  )
}

function NewVenueDialog({
  canKeep,
  onUse,
  onClose,
}: {
  canKeep: boolean
  onUse: (draft: VenueDraft) => void
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null)
  const [radius, setRadius] = useState(String(VENUE_RADIUS_DEFAULT))
  const [keep, setKeep] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const radiusNumber = radius === '' ? NaN : Number(radius)

  const use = () => {
    const parsed = eventVenueSchema.safeParse({
      name,
      address,
      lat: position?.lat,
      lng: position?.lng,
      radiusM: radiusNumber,
      keep: canKeep && keep,
    })
    if (!parsed.success) {
      // 주소를 고르기 전이면 그 안내를 먼저 보여 준다.
      const first = parsed.error.issues.find((i) => i.path[0] === 'address') ?? parsed.error.issues[0]!
      return setMessage(first.message)
    }
    onUse(parsed.data)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[90dvh] content-start overflow-y-auto max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:max-w-full max-md:translate-x-0 max-md:translate-y-0"
      >
        <DialogTitle>새 장소 입력</DialogTitle>
        <DialogDescription>
          {canKeep ? '주소를 검색하면 지도에 표시돼요.' : '이 일정에만 쓰는 장소예요.'}
        </DialogDescription>
        <AddressSearch
          onPick={(place) => {
            setPosition({ lat: place.lat, lng: place.lng })
            setAddress(place.address)
            setName((current) => current || place.name)
            setMessage(null)
          }}
        />
        <VenueMap
          position={position}
          radiusM={Math.min(Math.max(radiusNumber || VENUE_RADIUS_DEFAULT, VENUE_RADIUS_MIN), VENUE_RADIUS_MAX)}
          onMove={setPosition}
        />
        {address && <p className="text-caption text-muted-foreground">{address}</p>}
        <Field>
          <FieldLabel htmlFor="new-venue-name">장소 이름</FieldLabel>
          <Input id="new-venue-name" className="h-11" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field>
          <FieldLabel htmlFor="new-venue-radius">입장 반경 (m)</FieldLabel>
          <Input
            id="new-venue-radius"
            className="h-11"
            inputMode="numeric"
            value={radius}
            onChange={(e) => /^\d{0,4}$/.test(e.target.value) && setRadius(e.target.value)}
          />
        </Field>
        {canKeep && (
          <label className="flex min-h-12 items-center justify-between gap-3">
            <span>
              <b className="block text-label">다음에도 쓰기</b>
              <span className="text-caption text-muted-foreground">켜면 장소 목록에 남아요</span>
            </span>
            <Switch checked={keep} onCheckedChange={setKeep} />
          </label>
        )}
        {message && (
          <p role="alert" className="text-label text-destructive">
            {message}
          </p>
        )}
        <Button type="button" className="h-12" onClick={use}>
          이 장소 사용하기
        </Button>
        <DialogClose render={<Button variant="outline" />}>닫기</DialogClose>
      </DialogContent>
    </Dialog>
  )
}
