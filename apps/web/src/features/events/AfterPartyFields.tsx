import { useState } from 'react'
import type { AfterPartyInput } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { AddressSearch } from '@/features/venues/AddressSearch'
import { FormCard } from '@/features/registration/FormCard'
import type { PartyDraft } from './afterPartyForm'

const link = 'min-h-11 text-label font-bold text-highlight-text'

/** 일정 폼의 뒤풀이 칸. 연습과 기타에만 나온다. */
export function AfterPartyFields({
  value,
  onChange,
  error,
}: {
  value: PartyDraft
  onChange: (next: PartyDraft) => void
  error?: string
}) {
  const [searching, setSearching] = useState(false)
  const { place } = value

  return (
    <FormCard title="뒤풀이">
      <Field orientation="horizontal">
        <Checkbox id="party-on" checked={value.on} onCheckedChange={(on) => onChange({ ...value, on })} />
        <div>
          <FieldLabel htmlFor="party-on">뒤풀이 있음</FieldLabel>
          <FieldDescription>참석 여부를 따로 받아요.</FieldDescription>
        </div>
      </Field>
      {value.on && (
        <>
          <Field data-invalid={error ? true : undefined}>
            <FieldLabel htmlFor="party-time">시작 시각</FieldLabel>
            <Input
              id="party-time"
              type="time"
              className="h-11"
              value={value.time}
              aria-invalid={error ? true : undefined}
              onChange={(e) => onChange({ ...value, time: e.target.value })}
            />
            {error && <FieldError>{error}</FieldError>}
          </Field>
          <Field>
            <FieldLabel>장소{!place && <span className="font-normal text-muted-foreground">(선택)</span>}</FieldLabel>
            {place ? (
              <>
                <div className="border border-input bg-card px-3 py-2.5">
                  <p className="text-label font-bold">{place.name}</p>
                  <p className="text-caption font-normal break-words text-muted-foreground">{place.address}</p>
                </div>
                <div className="flex gap-4">
                  <button type="button" className={link} onClick={() => setSearching(true)}>
                    장소 바꾸기
                  </button>
                  <button type="button" className={link} onClick={() => onChange({ ...value, place: null })}>
                    장소 지우기
                  </button>
                </div>
              </>
            ) : (
              <>
                <Button type="button" variant="outline" className="h-11" onClick={() => setSearching(true)}>
                  주소로 장소 찾기
                </Button>
                <FieldDescription>아직 안 정했으면 비워 두고 나중에 채워 주세요.</FieldDescription>
              </>
            )}
          </Field>
        </>
      )}
      {searching && (
        <PlaceDialog
          initial={place}
          onClose={() => setSearching(false)}
          onUse={(next) => {
            onChange({ ...value, place: next })
            setSearching(false)
          }}
        />
      )}
    </FormCard>
  )
}

function PlaceDialog({
  initial,
  onUse,
  onClose,
}: {
  initial: AfterPartyInput['place']
  onUse: (place: NonNullable<AfterPartyInput['place']>) => void
  onClose: () => void
}) {
  const [picked, setPicked] = useState(initial)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[90dvh] content-start overflow-y-auto max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:max-w-full max-md:translate-x-0 max-md:translate-y-0"
      >
        <DialogTitle>뒤풀이 장소</DialogTitle>
        <DialogDescription>이 일정에만 적어요. 장소 목록에는 남지 않아요.</DialogDescription>
        <AddressSearch onPick={setPicked} />
        {picked && (
          <>
            <p className="text-caption break-words text-muted-foreground">{picked.address}</p>
            <Field>
              <FieldLabel htmlFor="party-place-name">장소 이름</FieldLabel>
              <Input
                id="party-place-name"
                className="h-11"
                maxLength={100}
                value={picked.name}
                onChange={(e) => setPicked({ ...picked, name: e.target.value })}
              />
            </Field>
          </>
        )}
        <Button type="button" className="h-12" disabled={!picked?.name.trim()} onClick={() => onUse(picked!)}>
          이 장소 사용하기
        </Button>
        <DialogClose render={<Button variant="outline" />}>닫기</DialogClose>
      </DialogContent>
    </Dialog>
  )
}
