import { useState } from 'react'
import { CalendarIcon } from 'lucide-react'
import { dayKey, DateCalendar, parseDay } from '@/components/PickerCalendar'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

interface Props {
  /** YYYY-MM-DD, 비어 있으면 '' */
  value: string
  onChange: (value: string) => void
  /** 이 날짜(YYYY-MM-DD) 이후는 고를 수 없다. 기본은 오늘. */
  max?: string
  invalid?: boolean
  'aria-label'?: string
  className?: string
}

/** 날짜 선택(년월일). 오늘 이후(미래)는 고를 수 없다. */
export function DatePicker({ value, onChange, max, invalid, className, ...rest }: Props) {
  const [open, setOpen] = useState(false)
  const [today] = useState(() => dayKey(new Date()))
  const selected = value ? parseDay(value) : undefined

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            aria-label={rest['aria-label']}
            aria-invalid={invalid ? true : undefined}
            className={cn('w-full justify-between font-normal', !selected && 'text-muted-foreground', className)}
          />
        }
      >
        {selected
          ? `${selected.getFullYear()}년 ${selected.getMonth() + 1}월 ${selected.getDate()}일`
          : '날짜 선택'}
        <CalendarIcon aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] p-2">
        <DateCalendar
          value={value}
          max={max ?? today}
          onPick={(next) => {
            onChange(next)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
