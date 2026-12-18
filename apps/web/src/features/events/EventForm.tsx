import { useState, type FormEvent } from 'react'
import {
  AFTER_PARTY_TYPES,
  PART_EVENT_TYPES,
  EVENT_MEMO_MAX_LENGTH,
  eventInputSchema,
  type EventDto,
  type EventFormOptions,
  type EventTargetScope,
  type EventType,
} from '@gentle-brothers/shared'
import { dayKey } from '@/components/PickerCalendar'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toast'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { FormCard } from '@/features/registration/FormCard'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'
import type { BulkPreset } from './BulkEventForm'
import { useSaveEvent } from './hooks'
import { EVENT_TYPE_LABEL, toKstParts } from './labels'
import { AttendancePreview } from './AttendancePreview'
import { RehearsalStructure } from './RehearsalStructure'
import { useVenueChoice } from './useVenueChoice'
import { VenueField } from './VenueField'
import {
  emptySchedule,
  scheduleFrom,
  scheduleInput,
  validateSchedule,
  type Schedule,
  type ScheduleErrors,
} from './schedule'
import { TargetCard } from './TargetCard'
import { AfterPartyFields } from './AfterPartyFields'
import { partyFrom, partyInput } from './afterPartyForm'
import { DateTimeRange } from './DateTimeRange'

type ErrorKey = 'title' | 'venueId' | 'partIds' | 'memo' | 'afterParty' | 'chatUrl'
type Errors = Partial<Record<ErrorKey, string>>

/** 일정 만들기와 수정(ST-04). event가 있으면 수정이고, template은 복제해서 만들 때 채울 내용이다. */
export function EventForm({
  event,
  template,
  options,
  wide,
  onCreated,
  onUpdated,
  onBulk,
}: {
  event: EventDto | null
  template?: EventDto | null
  options: EventFormOptions
  /** PC에서 정보와 대상을 두 열로 놓는다(운영진 레이아웃). */
  wide: boolean
  onCreated: (event: EventDto) => void
  onUpdated: () => void
  /** 새 연습을 만들 때만 넘긴다. */
  onBulk?: (preset: BulkPreset) => void
}) {
  const save = useSaveEvent(event?.id)
  const [now] = useState(() => new Date())
  const source = event ?? template ?? null
  const start = source ? toKstParts(source.startsAt) : null

  // 수정할 때는 이미 파트 일정이면 운영진도 파트를 바꿀 수 있다.
  const allowAll = options.canCreateAll
  const allowParts = options.canCreateParts || (options.canCreateAll && event?.targetScope === 'PARTS')
  // 파트 담당은 내 파트가 꼭 들어가야 한다. 운영진이 있는 일정을 고칠 때는 제한이 없다.
  const required = options.requiredPart && (!options.canCreateAll || !event) ? options.requiredPart : null

  const initialScope: EventTargetScope = source?.targetScope ?? (allowAll ? 'ALL' : 'PARTS')
  const [title, setTitle] = useState(source?.title ?? '')
  const [chosenType, setType] = useState<EventType>(source?.type ?? 'REHEARSAL')
  const [date, setDate] = useState(start?.date ?? dayKey(now))
  const venue = useVenueChoice(
    source?.venue.id && (event || options.venues.some((v) => v.id === source.venue.id)) ? source.venue.id : '',
  )
  const [scope, setScope] = useState<EventTargetScope>(
    (initialScope === 'ALL' && !allowAll) || (initialScope === 'PARTS' && !allowParts)
      ? allowAll ? 'ALL' : 'PARTS'
      : initialScope,
  )
  // 파트 일정은 연습과 기타만. 예전에 만든 파트 공연, MT를 고칠 때는 그 종류를 남긴다.
  const typeAllowed = (value: EventType) =>
    scope !== 'PARTS' || PART_EVENT_TYPES.includes(value) || (event?.targetScope === 'PARTS' && value === event.type)
  const type = typeAllowed(chosenType) ? chosenType : 'REHEARSAL'
  const types = (Object.keys(EVENT_TYPE_LABEL) as EventType[]).filter(typeAllowed)
  const [partIds, setPartIds] = useState<string[]>(
    source?.parts.length ? source.parts.map((p) => p.id) : options.requiredPart ? [options.requiredPart.id] : [],
  )
  const [memo, setMemo] = useState(source?.memo ?? '')
  const [party, setParty] = useState(() => partyFrom(source))
  const [countsAttendance, setCountsAttendance] = useState(source?.countsAttendance ?? false)
  // 수정할 때는 일정에 연결된 공연을, 새 연습은 준비 중인 공연을 쓴다.
  const concert = event?.concert ?? options.concert
  // 복제한 원본의 공연이 지금 준비 중인 공연과 다르면 고른 곡을 가져오지 않는다.
  const sameConcert = Boolean(source?.concert && source.concert.id === concert?.id)
  const [schedule, setSchedule] = useState<Schedule>(() =>
    source ? scheduleFrom(source, sameConcert) : emptySchedule(),
  )
  const [timeErrors, setTimeErrors] = useState<ScheduleErrors>({})
  const [errors, setErrors] = useState<Errors>({})
  /** 저장에 실패한 이유. 성공은 toast로 알린다. */
  const [message, setMessage] = useState<string | null>(null)

  // 지금 일정이 쓰는 장소는 그 뒤에 사용을 멈췄어도 선택지에 남긴다.
  const venues = [
    ...options.venues.map((v) => ({ value: v.id, label: v.name })),
    ...(event && !options.venues.some((v) => v.id === event.venue.id)
      ? [{ value: event.venue.id, label: `${event.venue.name} (${'isOneOff' in event.venue && event.venue.isOneOff ? '일회성' : '사용 중지'})` }]
      : []),
  ]

  const clear = (key: ErrorKey) => {
    setErrors((current) => ({ ...current, [key]: undefined }))
    setMessage(null)
  }

  const changeSchedule = (next: Schedule) => {
    setSchedule(next)
    setTimeErrors({})
    setMessage(null)
  }
  const rehearsal = type === 'REHEARSAL'
  const partyAllowed = AFTER_PARTY_TYPES.includes(type)
  // 종일은 출석을 받지 않는 일정에서만 쓴다.
  const allDayAllowed = !rehearsal && !(scope === 'ALL' && countsAttendance)
  const effective = { ...schedule, allDay: allDayAllowed && schedule.allDay }
  // 1부·2부의 참석 파트를 고를 수 있는 범위: 이 일정의 대상
  const targetPartIds =
    scope === 'PARTS' ? partIds : options.parts.filter((p) => p.isActive).map((p) => p.id)

  const submit = (formEvent: FormEvent) => {
    formEvent.preventDefault()
    const parsed = eventInputSchema.safeParse({
      title,
      type,
      venueId: venue.forValidation,
      targetScope: scope,
      partIds: scope === 'PARTS' ? partIds : [],
      memo,
      countsAttendance: !rehearsal && scope === 'ALL' && countsAttendance,
      ...scheduleInput(effective, date, rehearsal, Boolean(concert)),
      afterParty: partyAllowed ? partyInput(party, date, effective.allDay ? '00:00' : effective.startTime) : null,
    })
    const nextTime = validateSchedule(effective, {
      rehearsal,
      hasConcert: Boolean(concert),
      targetPartIds,
    })
    const next: Errors = {}
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] === 'afterParty' && issue.path[1] === 'chatUrl' ? 'chatUrl' : issue.path[0]
        next[key as ErrorKey] ??= issue.message
      }
    }
    if (scope === 'PARTS' && required && !partIds.includes(required.id)) {
      next.partIds = `내 파트(${required.name})를 하나 이상 골라 주세요`
    }
    setErrors(next)
    setTimeErrors(nextTime)
    if (!parsed.success || next.partIds || Object.keys(nextTime).length > 0) {
      return setMessage('입력을 확인해 주세요.')
    }
    venue.resolve().then(
      (venueId) => save.mutate({ ...parsed.data, venueId }, {
      onSuccess: (saved) => {
        if (!event) return onCreated(saved)
        toast.add({ title: '수정 완료했어요' })
        onUpdated()
      },
      onError: (error) =>
        // 서버가 거절한 이유(권한, 장소, 파트, 취소)는 문구를 그대로 보여 준다.
        setMessage(
          error instanceof ApiError && error.status < 500
            ? error.message
            : '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
        ),
      }),
      () => setMessage('장소를 저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.'),
    )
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
          className={cn('grid w-full', types.length === 2 ? 'grid-cols-2' : types.length === 3 ? 'grid-cols-3' : 'grid-cols-4')}
          value={[type]}
          onValueChange={(value) => value[0] && setType(value[0] as EventType)}
        >
          {types.map((key) => (
            <ToggleGroupItem key={key} value={key}>
              {EVENT_TYPE_LABEL[key]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      {!rehearsal && scope === 'ALL' && (
        <Field orientation="horizontal">
          <Checkbox
            id="event-counts"
            checked={countsAttendance}
            onCheckedChange={(checked) => {
              setCountsAttendance(checked)
              setMessage(null)
            }}
          />
          <div>
            <FieldLabel htmlFor="event-counts">출석 점수 반영</FieldLabel>
            <FieldDescription>켜면 입장, 퇴장을 받고 출석 점수와 출석률에 넣어요.</FieldDescription>
          </div>
        </Field>
      )}
      <DateTimeRange
        date={date}
        value={schedule}
        maxDate={`${now.getFullYear() + 2}-12-31`}
        allDayAllowed={allDayAllowed}
        errors={timeErrors}
        onDate={(value) => {
          setDate(value)
          setMessage(null)
        }}
        onChange={changeSchedule}
      />
      <VenueField
        options={venues}
        choice={venue}
        canKeep={allowAll}
        error={errors.venueId}
        onChange={() => clear('venueId')}
      />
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
    <TargetCard
      options={options}
      allowAll={allowAll}
      allowParts={allowParts}
      scope={scope}
      partIds={partIds}
      requiredName={required?.name}
      error={errors.partIds}
      onScope={(next) => {
        setScope(next)
        clear('partIds')
      }}
      onParts={(next) => {
        setPartIds(next)
        clear('partIds')
      }}
    />
  )

  const submitLabel = event ? '저장하기' : '일정 만들기'

  return (
    <form id="event-form" noValidate onSubmit={submit} className="flex flex-col gap-4">
      {onBulk && allowAll && type === 'REHEARSAL' && (
        <div className="flex flex-col gap-2.5 border border-highlight bg-card px-4 py-3 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-label font-bold">여러 회차를 한 번에 만들 수 있어요</p>
            <p className="text-caption text-muted-foreground">지금 적은 시간, 장소, 대상, 연습 구성을 가져가요.</p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => onBulk({ venueId: venue.venueId, scope, partIds, schedule: { ...schedule, endDays: 0, allDay: false } })}
          >
            일괄 등록하기
          </Button>
        </div>
      )}

      <div
        className={cn('flex min-w-0 flex-col gap-4', wide && 'md:grid md:grid-cols-[7fr_5fr] md:items-start')}
      >
        {info}
        <div className="flex min-w-0 flex-col gap-4">
          {target}
          {partyAllowed && (
            <AfterPartyFields
              value={party}
              error={errors.afterParty}
              chatError={errors.chatUrl}
              links={options.afterPartyLinks}
              onChange={(next) => {
                setParty(next)
                clear('afterParty')
                clear('chatUrl')
              }}
            />
          )}
          {rehearsal && (
            <FormCard title="연습 구성">
              <RehearsalStructure
                value={schedule}
                onChange={changeSchedule}
                options={options}
                concert={concert}
                targetPartIds={targetPartIds}
                errors={timeErrors}
              />
            </FormCard>
          )}
          {rehearsal && schedule.split && (
            <AttendancePreview options={options} schedule={schedule} targetPartIds={targetPartIds} />
          )}
        </div>
      </div>

      {message && (
        <p role="alert" className="text-label text-destructive">
          {message}
        </p>
      )}

      {/* 모바일은 하단 탭 바로 위에 고정해 한 손으로 누를 수 있게 한다. PC는 제목 오른쪽 버튼을 쓴다. */}
      <div className="sticky bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] -mx-5 border-t border-border bg-background px-5 py-3 md:hidden">
        <Button type="submit" size="lg" className="w-full" disabled={save.isPending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
