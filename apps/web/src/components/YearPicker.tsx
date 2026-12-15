import { useState } from 'react'
import { CalendarIcon } from 'lucide-react'
import { MIN_RECORD_YEAR } from '@gentle-brothers/shared'
import { YearGrid } from '@/components/YearGrid'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

interface Props {
  value: number | null
  onChange: (year: number) => void
  invalid?: boolean
  'aria-label'?: string
  className?: string
}

/** 연도만 고른다. 2007년보다 이른 연도는 보이지 않고, 올해보다 늦은 연도는 보이지만 고를 수 없다. */
export function YearPicker({ value, onChange, invalid, className, ...rest }: Props) {
  const [open, setOpen] = useState(false)
  const [thisYear] = useState(() => new Date().getFullYear())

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
        {value ? `${value}년` : '연도 선택'}
        <CalendarIcon aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 max-w-[calc(100vw-2rem)] p-2">
        <YearGrid
          value={value}
          min={MIN_RECORD_YEAR}
          max={thisYear}
          onPick={(year) => {
            onChange(year)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
