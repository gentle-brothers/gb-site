import { useId } from 'react'
import { DatePicker } from '@/components/DatePicker'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { addDays, daysBetween, type Schedule, type ScheduleErrors } from './schedule'

/** 시작일시와 종료일시. 종료일은 시작일과의 간격(endDays)으로 다뤄 시작일을 따라간다. */
export function DateTimeRange({
  date,
  value,
  maxDate,
  allDayAllowed,
  errors,
  onDate,
  onChange,
}: {
  date: string
  value: Schedule
  maxDate: string
  /** 출석을 받는 일정은 시각이 있어야 지각, 조퇴를 판정할 수 있다. */
  allDayAllowed: boolean
  errors: ScheduleErrors
  onDate: (date: string) => void
  onChange: (next: Schedule) => void
}) {
  const id = useId()
  const allDay = allDayAllowed && value.allDay
  const endDate = date ? addDays(date, value.endDays) : ''
  const rows = [
    { key: 'startTime', label: '시작', date, setDate: onDate },
    {
      key: 'endTime',
      label: '종료',
      date: endDate,
      setDate: (next: string) => onChange({ ...value, endDays: date ? daysBetween(date, next) : 0 }),
    },
  ] as const

  return (
    <div className="flex flex-col gap-3">
      {rows.map((row) => (
        <Field key={row.key} data-invalid={errors[row.key] ? true : undefined}>
          <FieldLabel htmlFor={`${id}-${row.key}`}>{row.label}</FieldLabel>
          <div className="flex gap-2">
            <DatePicker
              aria-label={`${row.label} 날짜`}
              className="h-11 min-w-0 flex-1"
              value={row.date}
              max={maxDate}
              invalid={Boolean(errors[row.key])}
              onChange={row.setDate}
            />
            {!allDay && (
              <Input
                id={`${id}-${row.key}`}
                name={row.key}
                type="time"
                aria-label={`${row.label} 시각`}
                className="h-11 w-34 shrink-0 px-2"
                value={value[row.key]}
                aria-invalid={errors[row.key] ? true : undefined}
                onChange={(e) => onChange({ ...value, [row.key]: e.target.value })}
              />
            )}
          </div>
          {errors[row.key] && <FieldError>{errors[row.key]}</FieldError>}
        </Field>
      ))}
      {value.endDays > 0 && (
        <p role="status" className="text-caption font-semibold text-highlight-text">
          {value.endDays}박 {value.endDays + 1}일 일정이에요.
        </p>
      )}
      {allDayAllowed && (
        <Field orientation="horizontal">
          <Checkbox
            id={`${id}-all-day`}
            checked={value.allDay}
            onCheckedChange={(checked) => onChange({ ...value, allDay: checked })}
          />
          <div>
            <FieldLabel htmlFor={`${id}-all-day`}>종일</FieldLabel>
            <FieldDescription>시작일 0시부터 종료일 끝까지예요.</FieldDescription>
          </div>
        </Field>
      )}
    </div>
  )
}
