import { useState, type FormEvent } from 'react'
import {
  EVENT_MEMO_MAX_LENGTH,
  eventInputSchema,
  type EventDto,
  type EventFormOptions,
  type EventTargetScope,
  type EventType,
} from '@gentle-brothers/shared'
import { DatePicker } from '@/components/DatePicker'
import { dayKey } from '@/components/PickerCalendar'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Button } from '@/components/ui/button'
import { FormCard } from '@/features/registration/FormCard'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useSaveEvent } from './hooks'
import { EVENT_TYPE_LABEL, fromKstParts, toKstParts } from './labels'
import { PiecePicker } from './PiecePicker'
import { TargetParts } from './TargetParts'

type ErrorKey = 'title' | 'startsAt' | 'endsAt' | 'venueId' | 'partIds' | 'memo' | 'pieceIds'
type Errors = Partial<Record<ErrorKey, string>>

/** 일정 만들기와 수정(ST-04). event가 있으면 수정이고, template은 복제해서 만들 때 채울 내용이다. */
export function EventForm({
  event,
  template,
  options,
  wide,
  onCreated,
}: {
  event: EventDto | null
  template?: EventDto | null
  options: EventFormOptions
  /** PC에서 정보와 대상을 두 열로 놓는다(운영진 레이아웃). */
  wide: boolean
  onCreated: (event: EventDto) => void
}) {
  const save = useSaveEvent(event?.id)
  const [now] = useState(() => new Date())
  const source = event ?? template ?? null
  const start = source ? toKstParts(source.startsAt) : null
  const end = source ? toKstParts(source.endsAt) : null

  // 수정할 때는 이미 파트 일정이면 운영진도 파트를 바꿀 수 있다.
  const allowAll = options.canCreateAll
  const allowParts = options.canCreateParts || (options.canCreateAll && event?.targetScope === 'PARTS')
  // 파트 담당은 내 파트가 꼭 들어가야 한다. 운영진이 있는 일정을 고칠 때는 제한이 없다.
  const required = options.requiredPart && (!options.canCreateAll || !event) ? options.requiredPart : null

  const initialScope: EventTargetScope = source?.targetScope ?? (allowAll ? 'ALL' : 'PARTS')
  const [title, setTitle] = useState(source?.title ?? '')
  const [type, setType] = useState<EventType>(source?.type ?? 'REHEARSAL')
  const [date, setDate] = useState(start?.date ?? dayKey(now))
  const [startTime, setStartTime] = useState(start?.time ?? '14:00')
  const [endTime, setEndTime] = useState(end?.time ?? '18:00')
  const [venueId, setVenueId] = useState(
    source?.venue.id && (event || options.venues.some((v) => v.id === source.venue.id)) ? source.venue.id : '',
  )
  const [scope, setScope] = useState<EventTargetScope>(
    (initialScope === 'ALL' && !allowAll) || (initialScope === 'PARTS' && !allowParts)
      ? allowAll ? 'ALL' : 'PARTS'
      : initialScope,
  )
  const [partIds, setPartIds] = useState<string[]>(
    source?.parts.length ? source.parts.map((p) => p.id) : options.requiredPart ? [options.requiredPart.id] : [],
  )
  const [memo, setMemo] = useState(source?.memo ?? '')
  // 수정할 때는 일정에 연결된 공연을, 새 연습은 준비 중인 공연을 쓴다.
  const concert = event?.concert ?? options.concert
  // 복제한 원본의 공연이 지금 준비 중인 공연과 다르면 고른 곡을 가져오지 않는다.
  const sameConcert = Boolean(source?.concert && source.concert.id === concert?.id)
  const [music, setMusic] = useState({
    runThrough: sameConcert ? source!.runThrough : true,
    pieceIds: sameConcert ? source!.pieceIds : [],
  })
  const [errors, setErrors] = useState<Errors>({})
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const canceled = Boolean(event?.canceledAt)
  // 지금 일정이 쓰는 장소는 그 뒤에 사용을 멈췄어도 선택지에 남긴다.
  const venues = [
    ...options.venues.map((v) => ({ value: v.id, label: v.name })),
    ...(event && !options.venues.some((v) => v.id === event.venue.id)
      ? [{ value: event.venue.id, label: `${event.venue.name} (사용 중지)` }]
      : []),
  ]

  const clear = (key: ErrorKey) => {
    setErrors((current) => ({ ...current, [key]: undefined }))
    setMessage(null)
  }

  const submit = (formEvent: FormEvent) => {
    formEvent.preventDefault()
    const parsed = eventInputSchema.safeParse({
      title,
      type,
      startsAt: fromKstParts(date, startTime),
      endsAt: fromKstParts(date, endTime),
      venueId,
      targetScope: scope,
      partIds: scope === 'PARTS' ? partIds : [],
      memo,
      // 공연이 없으면 고를 곡이 없어 기본값(런쓰루)으로 보낸다.
      runThrough: concert ? music.runThrough : true,
      pieceIds: concert && !music.runThrough ? music.pieceIds : [],
    })
    const next: Errors = {}
    if (!parsed.success) {
      for (const issue of parsed.error.issues) next[issue.path[0] as ErrorKey] ??= issue.message
    }
    if (scope === 'PARTS' && required && !partIds.includes(required.id)) {
      next.partIds = `내 파트(${required.name})를 하나 이상 골라 주세요`
    }
    setErrors(next)
    if (!parsed.success || next.partIds) {
      return setMessage({ kind: 'error', text: '입력을 확인해 주세요.' })
    }
    save.mutate(parsed.data, {
      onSuccess: (saved) => {
        if (!event) return onCreated(saved)
        setMessage({ kind: 'ok', text: '저장했어요.' })
      },
      onError: (error) =>
        setMessage({
          kind: 'error',
          // 서버가 거절한 이유(권한, 장소, 파트, 취소)는 문구를 그대로 보여 준다.
          text:
            error instanceof ApiError && error.status < 500
              ? error.message
              : '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
        }),
    })
  }

  const info = (
    <FormCard title="일정 정보">
      <Field data-invalid={errors.title ? true : undefined}>
        <FieldLabel htmlFor="event-title">제목</FieldLabel>
        <Input
          id="event-title"
          className="h-11"
          value={title}
          placeholder="예: 정기 연습"
          aria-invalid={errors.title ? true : undefined}
          onChange={(e) => {
            setTitle(e.target.value)
            clear('title')
          }}
        />
        {errors.title && <FieldError>{errors.title}</FieldError>}
      </Field>
      <Field>
        <FieldLabel>종류</FieldLabel>
        <ToggleGroup
          variant="outline"
          spacing={2}
          aria-label="종류"
          className="grid w-full grid-cols-4"
          value={[type]}
          onValueChange={(value) => value[0] && setType(value[0] as EventType)}
        >
          {(Object.keys(EVENT_TYPE_LABEL) as EventType[]).map((key) => (
            <ToggleGroupItem key={key} value={key}>
              {EVENT_TYPE_LABEL[key]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      <Field data-invalid={errors.startsAt ? true : undefined}>
        <FieldLabel>날짜</FieldLabel>
        <DatePicker
          aria-label="날짜"
          className="h-11"
          value={date}
          max={`${now.getFullYear() + 2}-12-31`}
          invalid={Boolean(errors.startsAt)}
          onChange={(value) => {
            setDate(value)
            clear('startsAt')
          }}
        />
      </Field>
      <div className="grid grid-cols-2 items-start gap-3">
        <Field data-invalid={errors.startsAt ? true : undefined}>
          <FieldLabel htmlFor="event-start">시작</FieldLabel>
          <Input
            id="event-start"
          className="h-11"
            type="time"
            value={startTime}
            aria-invalid={errors.startsAt ? true : undefined}
            onChange={(e) => {
              setStartTime(e.target.value)
              clear('startsAt')
              clear('endsAt')
            }}
          />
          {errors.startsAt && <FieldError>{errors.startsAt}</FieldError>}
        </Field>
        <Field data-invalid={errors.endsAt ? true : undefined}>
          <FieldLabel htmlFor="event-end">종료</FieldLabel>
          <Input
            id="event-end"
          className="h-11"
            type="time"
            value={endTime}
            aria-invalid={errors.endsAt ? true : undefined}
            onChange={(e) => {
              setEndTime(e.target.value)
              clear('endsAt')
            }}
          />
          {errors.endsAt && <FieldError>{errors.endsAt}</FieldError>}
        </Field>
      </div>
      <Field data-invalid={errors.venueId ? true : undefined}>
        <FieldLabel>장소</FieldLabel>
        <Select
          value={venueId || null}
          items={venues}
          onValueChange={(value) => {
            setVenueId(value ?? '')
            clear('venueId')
          }}
        >
          <SelectTrigger aria-label="장소" aria-invalid={errors.venueId ? true : undefined} className="w-full data-[size=default]:h-11">
            <SelectValue placeholder="장소를 골라 주세요" />
          </SelectTrigger>
          <SelectContent>
            {venues.map((venue) => (
              <SelectItem key={venue.value} value={venue.value}>
                {venue.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldDescription>사용 중인 장소만 나와요.</FieldDescription>
        {errors.venueId && <FieldError>{errors.venueId}</FieldError>}
      </Field>
      <Field data-invalid={errors.memo ? true : undefined}>
        <FieldLabel htmlFor="event-memo">
          메모<span className="font-normal text-muted-foreground">(선택)</span>
        </FieldLabel>
        <Textarea
          id="event-memo"
          value={memo}
          maxLength={EVENT_MEMO_MAX_LENGTH}
          placeholder="준비물, 안내 사항 등"
          onChange={(e) => {
            setMemo(e.target.value)
            clear('memo')
          }}
        />
        {errors.memo && <FieldError>{errors.memo}</FieldError>}
      </Field>
    </FormCard>
  )

  const target = (
    <FormCard title={scope === 'PARTS' ? '대상 파트' : '대상'}>
      {allowAll && allowParts && (
        <ToggleGroup
          variant="outline"
          spacing={2}
          aria-label="대상 범위"
          className="grid w-full grid-cols-2"
          value={[scope]}
          onValueChange={(value) => {
            if (value[0]) setScope(value[0] as EventTargetScope)
            clear('partIds')
          }}
        >
          <ToggleGroupItem value="ALL">전체</ToggleGroupItem>
          <ToggleGroupItem value="PARTS">파트</ToggleGroupItem>
        </ToggleGroup>
      )}
      {scope === 'ALL' ? (
        <div className="flex flex-col gap-0.5 border border-border bg-muted px-4 py-3">
          <span className="text-label font-bold">전체 단원</span>
          <span className="text-caption text-muted-foreground">
            파트 일정은 파트장, 악장, 수석, 부수석이 만들어요.
          </span>
        </div>
      ) : (
        <TargetParts
          options={options}
          value={partIds}
          onChange={(next) => {
            setPartIds(next)
            clear('partIds')
          }}
          requiredName={required?.name}
          error={errors.partIds}
        />
      )}
    </FormCard>
  )

  const submitLabel = event ? '저장하기' : '일정 만들기'

  return (
    <form id="event-form" noValidate onSubmit={submit} className="flex flex-col gap-4">
      <fieldset
        disabled={canceled}
        className={cn('flex min-w-0 flex-col gap-4', wide && 'md:grid md:grid-cols-[7fr_5fr] md:items-start')}
      >
        {info}
        <div className="flex min-w-0 flex-col gap-4">
          {target}
          {type === 'REHEARSAL' && (
            <PiecePicker
              concert={concert}
              {...music}
              onChange={(next) => {
                setMusic(next)
                clear('pieceIds')
              }}
              error={errors.pieceIds}
            />
          )}
        </div>
      </fieldset>

      {message && (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={cn('text-label', message.kind === 'error' ? 'text-destructive' : 'text-highlight-text')}
        >
          {message.text}
        </p>
      )}

      {/* 모바일은 하단 탭 바로 위에 고정해 한 손으로 누를 수 있게 한다. PC는 제목 오른쪽 버튼을 쓴다. */}
      {!canceled && (
        <div className="sticky bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] -mx-5 border-t border-border bg-background px-5 py-3 md:hidden">
          <Button type="submit" size="lg" className="w-full" disabled={save.isPending}>
            {submitLabel}
          </Button>
        </div>
      )}
    </form>
  )
}
