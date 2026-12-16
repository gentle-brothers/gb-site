import { useState } from 'react'
import { CalendarIcon } from 'lucide-react'
import { MonthCalendar, type YearMonth } from '@/components/PickerCalendar'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export type { YearMonth }

interface Props {
  value: YearMonth | null
  onChange: (value: YearMonth) => void
  /** 이 달 이후는 고를 수 없다. 기본은 이번 달. */
  max?: YearMonth
  invalid?: boolean
  'aria-label'?: string
  className?: string
}

/** 년월 선택(연도와 월만). 이번 달 이후(미래)는 고를 수 없다. */
export function MonthPicker({ value, onChange, max, invalid, className, ...rest }: Props) {
  const [open, setOpen] = useState(false)
  const [now] = useState(() => new Date())
  const last = max ?? { year: now.getFullYear(), month: now.getMonth() + 1 }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            aria-label={rest['aria-label']}
            aria-invalid={invalid ? true : undefined}
            className={cn('w-full justify-between font-normal', !value && 'text-muted-foreground', className)}
          />
        }
      >
        {value ? `${value.year}년 ${value.month}월` : '년월 선택'}
        <CalendarIcon aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] p-2">
        <MonthCalendar
          value={value}
          max={last}
          onPick={(next) => {
            onChange(next)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
