import { useState } from 'react'
import type { EventFormOptions } from '@gentle-brothers/shared'
import { parseDay } from '@/components/PickerCalendar'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { RehearsalStructure } from './RehearsalStructure'
import type { Schedule, ScheduleErrors } from './schedule'
import { scheduleSummary } from './segmentText'
import { TimeRange } from './TimeRange'

const dayText = (date: string) =>
  new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' }).format(parseDay(date)!)

/** 일괄 등록의 회차 하나. 직접 입력 문구, 시간, 연습 구성을 이 날짜만 바꿀 수 있다. */
export function BulkSession({
  date,
  title,
  text,
  onText,
  options,
  targetPartIds,
  schedule,
  custom,
  onSchedule,
  onRemove,
  errors,
  error,
}: {
  date: string
  title: string
  text: string
  /** 제목 규칙에 {직접 입력}이 없으면 생략한다. */
  onText?: (text: string) => void
  options: EventFormOptions
  targetPartIds: string[]
  schedule: Schedule
  /** 공통 설정과 다르게 정한 날짜 */
  custom: boolean
  /** null이면 공통 설정으로 되돌린다. */
  onSchedule: (next: Schedule | null) => void
  onRemove: () => void
  /** 따로 설정한 날짜의 입력 오류 */
  errors: ScheduleErrors
  error?: string
}) {
  const [open, setOpen] = useState(false)
  const day = dayText(date)

  return (
    <li className={cn('flex flex-col gap-2 border bg-card p-3', custom ? 'border-highlight' : 'border-border')}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-caption font-semibold text-highlight-text">
            {day}
            {custom && <span className="border border-highlight px-1.5 font-bold">따로 설정</span>}
          </p>
          <p className="text-body font-bold break-words">{title}</p>
          {scheduleSummary(options, schedule).map((line) => (
            <p key={line} className="text-caption text-muted-foreground">{line}</p>
          ))}
        </div>
        <Button type="button" variant="ghost" size="icon" aria-label={`${day} 빼기`} onClick={onRemove}>
          ✕
        </Button>
      </div>
      {onText && (
        <Input
          className="h-11"
          aria-label={`${day} 직접 입력`}
          placeholder="직접 입력 (선택)"
          value={text}
          onChange={(e) => onText(e.target.value)}
        />
      )}
      {error && <FieldError>{error}</FieldError>}
      {open ? (
        <div role="group" aria-label={`${day} 설정`} className="flex flex-col gap-3">
          <TimeRange value={schedule} onChange={onSchedule} errors={errors} />
          <RehearsalStructure
            value={schedule}
            onChange={onSchedule}
            options={options}
            concert={options.concert}
            targetPartIds={targetPartIds}
            errors={errors}
          />
          {custom && (
            <Button type="button" variant="outline" onClick={() => onSchedule(null)}>
              공통 설정으로 되돌리기
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            접기
          </Button>
        </div>
      ) : (
        <Button type="button" variant="outline" aria-label={`${day} 설정 바꾸기`} onClick={() => setOpen(true)}>
          {custom ? '이 날짜 설정 고치기' : '이 날짜만 바꾸기'}
        </Button>
      )}
    </li>
  )
}
