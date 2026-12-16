import { useId } from 'react'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { Schedule, ScheduleErrors } from './schedule'

/** 시작과 종료 시각 */
export function TimeRange({
  value,
  onChange,
  errors,
}: {
  value: Schedule
  onChange: (next: Schedule) => void
  errors: ScheduleErrors
}) {
  const id = useId()
  return (
    <div className="grid grid-cols-2 items-start gap-3">
      {(['startTime', 'endTime'] as const).map((key) => (
        <Field key={key} data-invalid={errors[key] ? true : undefined}>
          <FieldLabel htmlFor={`${id}-${key}`}>{key === 'startTime' ? '시작' : '종료'}</FieldLabel>
          <Input
            id={`${id}-${key}`}
            name={key}
            type="time"
            className="h-11"
            value={value[key]}
            aria-invalid={errors[key] ? true : undefined}
            onChange={(e) => onChange({ ...value, [key]: e.target.value })}
          />
          {errors[key] && <FieldError>{errors[key]}</FieldError>}
        </Field>
      ))}
    </div>
  )
}
