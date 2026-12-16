import { useRef, useState, type FormEvent } from 'react'
import {
  BULK_EVENT_MAX,
  BULK_TITLE_TOKENS,
  buildBulkTitle,
  eventBulkSchema,
  eventInputSchema,
  type EventFormOptions,
  type EventTargetScope,
} from '@gentle-brothers/shared'
import { dayKey } from '@/components/PickerCalendar'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FormCard } from '@/features/registration/FormCard'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'
import { BulkSession } from './BulkSession'
import { DateMultiCalendar } from './DateMultiCalendar'
import { useCreateEvents } from './hooks'
import { fromKstParts } from './labels'
import { PiecePicker, type Music } from './PiecePicker'
import { TargetCard } from './TargetCard'

/** 일정 만들기에서 넘겨받는 값 */
export interface BulkPreset {
  startTime: string
  endTime: string
  venueId: string
  scope: EventTargetScope
  partIds: string[]
  music: Music
}

type ErrorKey = 'startsAt' | 'endsAt' | 'venueId' | 'partIds' | 'dates' | 'template'

const DEFAULT_TEMPLATE = `정기연습 ${BULK_TITLE_TOKENS.seq}회차 ${BULK_TITLE_TOKENS.text}`

/** 연습 일괄 등록(ST-04). 공통 정보, 날짜, 제목 규칙을 정하고 회차별로 확인한 뒤 한 번에 만든다. */
export function BulkEventForm({
  options,
  preset,
  wide,
  onCreated,
}: {
  options: EventFormOptions
  preset?: BulkPreset
  wide: boolean
  onCreated: () => void
}) {
  const create = useCreateEvents()
  const templateInput = useRef<HTMLInputElement>(null)
  const allowAll = options.canCreateAll
  const allowParts = options.canCreateParts

  const [startTime, setStartTime] = useState(preset?.startTime ?? '14:00')
  const [endTime, setEndTime] = useState(preset?.endTime ?? '18:00')
  const [venueId, setVenueId] = useState(preset?.venueId ?? '')
  const [scope, setScope] = useState<EventTargetScope>(preset?.scope ?? (allowAll ? 'ALL' : 'PARTS'))
  const [partIds, setPartIds] = useState<string[]>(
    preset?.partIds.length ? preset.partIds : options.requiredPart ? [options.requiredPart.id] : [],
  )
  const [dates, setDates] = useState<string[]>([])
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE)
  const [startSeq, setStartSeq] = useState('1')
  const [music, setMusic] = useState<Music>(preset?.music ?? { runThrough: true, pieceIds: [] })
  const [texts, setTexts] = useState<Record<string, string>>({})
  const [custom, setCustom] = useState<Record<string, Music>>({})
  const [errors, setErrors] = useState<Partial<Record<ErrorKey, string>>>({})
  const [sessionErrors, setSessionErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')

  const concert = options.concert
  const [today] = useState(() => dayKey(new Date()))
  const seq = Math.max(0, Math.trunc(Number(startSeq) || 0))
  const hasText = template.includes(BULK_TITLE_TOKENS.text)
  const sessions = dates.map((date, index) => {
    const own = custom[date]
    return {
      date,
      own,
      music: own ?? music,
      title: buildBulkTitle(template, { seq: seq + index, date, text: texts[date] ?? '' }),
    }
  })

  const reset = () => {
    setErrors({})
    setSessionErrors({})
    setMessage('')
  }

  const toggleDate = (date: string) => {
    reset()
    setDates((current) =>
      current.includes(date) ? current.filter((d) => d !== date) : [...current, date].sort(),
    )
  }

  /** 커서 자리에 변수를 넣는다. */
  const insert = (token: string) => {
    const el = templateInput.current
    const from = el?.selectionStart ?? template.length
    const to = el?.selectionEnd ?? template.length
    setTemplate(template.slice(0, from) + token + template.slice(to))
    reset()
  }

  const submit = (formEvent: FormEvent) => {
    formEvent.preventDefault()
    reset()
    const events = sessions.map((session) => ({
      title: session.title,
      type: 'REHEARSAL' as const,
      startsAt: fromKstParts(session.date, startTime),
      endsAt: fromKstParts(session.date, endTime),
      venueId,
      targetScope: scope,
      partIds: scope === 'PARTS' ? partIds : [],
      memo: '',
      runThrough: concert ? session.music.runThrough : true,
      pieceIds: concert && !session.music.runThrough ? session.music.pieceIds : [],
    }))

    const common: Partial<Record<ErrorKey, string>> = {}
    const each: Record<string, string> = {}
    if (dates.length === 0) common.dates = '날짜를 하나 이상 골라 주세요'
    if (dates.length > BULK_EVENT_MAX) common.dates = `한 번에 ${BULK_EVENT_MAX}개까지 만들 수 있어요`
    if (!template.trim()) common.template = '제목을 입력해 주세요'
    if (!startTime) common.startsAt = '시작 시각을 입력해 주세요'
    if (!endTime) common.endsAt = '종료 시각을 입력해 주세요'
    else if (startTime && endTime <= startTime) common.endsAt = '종료 시각은 시작 시각보다 늦어야 해요'
    if (!venueId) common.venueId = '장소를 골라 주세요'
    if (scope === 'PARTS') {
      if (partIds.length === 0) common.partIds = '대상 파트를 하나 이상 골라 주세요'
      else if (options.requiredPart && !partIds.includes(options.requiredPart.id)) {
        common.partIds = `내 파트(${options.requiredPart.name})를 하나 이상 골라 주세요`
      }
    }
    // 회차마다 다를 수 있는 것은 제목과 연습곡이다.
    events.forEach((event, index) => {
      const parsed = eventInputSchema.safeParse(event)
      const issue = parsed.error?.issues.find((i) => i.path[0] === 'title' || i.path[0] === 'pieceIds')
      if (issue) each[dates[index]!] = issue.message
    })

    setErrors(common)
    setSessionErrors(each)
    const parsed = eventBulkSchema.safeParse({ events })
    if (Object.keys(common).length || Object.keys(each).length || !parsed.success) {
      return setMessage(
        Object.keys(each).length
          ? `${Object.keys(each).length}개 회차를 확인해 주세요.`
          : '입력을 확인해 주세요.',
      )
    }
    create.mutate(parsed.data, {
      onSuccess: onCreated,
      onError: (error) =>
        setMessage(
          error instanceof ApiError && error.status < 500
            ? error.message
            : '만들지 못했어요. 잠시 뒤 다시 시도해 주세요.',
        ),
    })
  }

  const venues = options.venues.map((v) => ({ value: v.id, label: v.name }))
  const submitLabel = dates.length ? `${dates.length}개 일정 만들기` : '일정 만들기'
  const column = 'flex min-w-0 flex-col gap-4'

  return (
    <form
      noValidate
      onSubmit={submit}
      // 입력 칸에서 Enter를 눌러도 여러 일정이 바로 만들어지지 않게 한다.
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault()
      }}
      className="flex flex-col gap-4"
    >
      <div className={cn(column, wide && 'md:grid md:grid-cols-[5fr_7fr] md:items-start')}>
        <div className={column}>
          <FormCard title="공통 정보">
            <div className="grid grid-cols-2 items-start gap-3">
              <Field data-invalid={errors.startsAt ? true : undefined}>
                <FieldLabel htmlFor="bulk-start">시작</FieldLabel>
                <Input id="bulk-start" type="time" className="h-11" value={startTime} onChange={(e) => { setStartTime(e.target.value); reset() }} />
                {errors.startsAt && <FieldError>{errors.startsAt}</FieldError>}
              </Field>
              <Field data-invalid={errors.endsAt ? true : undefined}>
                <FieldLabel htmlFor="bulk-end">종료</FieldLabel>
                <Input id="bulk-end" type="time" className="h-11" value={endTime} onChange={(e) => { setEndTime(e.target.value); reset() }} />
                {errors.endsAt && <FieldError>{errors.endsAt}</FieldError>}
              </Field>
            </div>
            <Field data-invalid={errors.venueId ? true : undefined}>
              <FieldLabel>장소</FieldLabel>
              <Select value={venueId || null} items={venues} onValueChange={(value) => { setVenueId(value ?? ''); reset() }}>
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
              {errors.venueId && <FieldError>{errors.venueId}</FieldError>}
            </Field>
          </FormCard>

          <TargetCard
            options={options}
            allowAll={allowAll}
            allowParts={allowParts}
            scope={scope}
            partIds={partIds}
            requiredName={options.requiredPart?.name}
            error={errors.partIds}
            onScope={(next) => { setScope(next); reset() }}
            onParts={(next) => { setPartIds(next); reset() }}
          />

          <FormCard title="날짜">
            <DateMultiCalendar value={dates} onToggle={toggleDate} />
            <p className="text-caption text-muted-foreground">
              날짜를 눌러 고르고, 다시 누르면 빠져요. <b className="text-foreground">{dates.length}일 선택</b>
            </p>
            {errors.dates && <FieldError>{errors.dates}</FieldError>}
          </FormCard>

          <FormCard title="제목 규칙">
            <Field data-invalid={errors.template ? true : undefined}>
              <FieldLabel htmlFor="bulk-template">제목</FieldLabel>
              <Input ref={templateInput} id="bulk-template" className="h-11" value={template} onChange={(e) => { setTemplate(e.target.value); reset() }} />
              {errors.template && <FieldError>{errors.template}</FieldError>}
            </Field>
            <div role="group" aria-label="제목에 넣기" className="flex flex-wrap gap-2">
              {Object.values(BULK_TITLE_TOKENS).map((token) => (
                <Button key={token} type="button" variant="outline" onClick={() => insert(token)}>
                  + {token.slice(1, -1)}
                </Button>
              ))}
            </div>
            <Field>
              <FieldLabel htmlFor="bulk-seq">순번 시작</FieldLabel>
              <Input id="bulk-seq" type="number" inputMode="numeric" min={0} className="h-11 w-28" value={startSeq} onChange={(e) => { setStartSeq(e.target.value); reset() }} />
              <FieldDescription>
                예:{' '}
                <b className="text-foreground">
                  {buildBulkTitle(template, { seq, date: dates[0] ?? today, text: '전체합주' })}
                </b>
              </FieldDescription>
            </Field>
          </FormCard>

          <PiecePicker concert={concert} value={music} onChange={(next) => { setMusic(next); reset() }} />
        </div>

        <FormCard title="회차 확인" note={`${sessions.length}개`}>
          <p className="text-caption text-muted-foreground">
            {sessions.length
              ? '날짜순으로 번호가 붙어요. 회차마다 문구와 연습곡을 바꿀 수 있어요.'
              : '날짜를 고르면 여기에서 회차를 확인해요.'}
          </p>
          <ul className="flex flex-col gap-2.5">
            {sessions.map((session) => (
              <BulkSession
                key={session.date}
                date={session.date}
                title={session.title}
                text={texts[session.date] ?? ''}
                onText={
                  hasText
                    ? (text) => { setTexts((current) => ({ ...current, [session.date]: text })); reset() }
                    : undefined
                }
                concert={concert}
                music={session.music}
                custom={Boolean(session.own)}
                onMusic={(next) => {
                  reset()
                  setCustom((current) => {
                    const rest = { ...current }
                    delete rest[session.date]
                    return next ? { ...rest, [session.date]: next } : rest
                  })
                }}
                onRemove={() => toggleDate(session.date)}
                error={sessionErrors[session.date]}
              />
            ))}
          </ul>
        </FormCard>
      </div>

      {message && (
        <p role="alert" className="text-label text-destructive">{message}</p>
      )}

      <Button type="submit" size="lg" className="hidden self-end md:inline-flex" disabled={create.isPending}>
        {submitLabel}
      </Button>
      <div className="sticky bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] -mx-5 border-t border-border bg-background px-5 py-3 md:hidden">
        <Button type="submit" size="lg" className="w-full" disabled={create.isPending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
