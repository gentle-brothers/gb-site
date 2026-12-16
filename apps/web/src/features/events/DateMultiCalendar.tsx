import { useState } from 'react'
import { dayKey, parseDay } from '@/components/PickerCalendar'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

/** 날짜 여러 개 고르기. 누르면 고르고 다시 누르면 뺀다. */
export function DateMultiCalendar({
  value,
  onToggle,
}: {
  /** 'YYYY-MM-DD' 목록 */
  value: string[]
  onToggle: (date: string) => void
}) {
  const [cursor, setCursor] = useState(() => {
    const start = (value[0] && parseDay(value[0])) || new Date()
    return new Date(start.getFullYear(), start.getMonth(), 1)
  })
  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const days = new Date(year, month + 1, 0).getDate()
  const move = (step: number) => setCursor(new Date(year, month + step, 1))

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Button type="button" variant="outline" size="icon" aria-label="이전 달" onClick={() => move(-1)}>
          ‹
        </Button>
        <span className="text-body font-bold" aria-live="polite">
          {year}년 {month + 1}월
        </span>
        <Button type="button" variant="outline" size="icon" aria-label="다음 달" onClick={() => move(1)}>
          ›
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {WEEKDAYS.map((day) => (
          <span key={day} className="py-1 text-caption text-muted-foreground">
            {day}
          </span>
        ))}
        {Array.from({ length: cursor.getDay() }, (_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const date = dayKey(new Date(year, month, i + 1))
          const picked = value.includes(date)
          return (
            <button
              key={date}
              type="button"
              aria-pressed={picked}
              aria-label={`${month + 1}월 ${i + 1}일`}
              data-date={date}
              onClick={() => onToggle(date)}
              className={cn('h-11 text-label', picked ? 'bg-primary font-bold text-primary-foreground' : 'font-normal')}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
    </div>
  )
}
