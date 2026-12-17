import { isAllDay } from '@gentle-brothers/shared'
import type { EventListItem } from '@gentle-brothers/shared'
import { Link } from 'react-router'
import { cn } from '@/lib/utils'
import { formatDay, toKstParts } from './labels'
import { eventsOn, monthCells } from './month'

/**
 * 월 달력. 모바일은 일정 있는 날에 점을 찍고 날짜를 눌러 고른다.
 * 넓은 화면은 칸에 시작 시각과 제목을 보여 주고 누르면 상세로 간다.
 */
export function MonthCalendar({
  month,
  events,
  today,
  selected,
  onSelect,
}: {
  month: string
  events: EventListItem[]
  today: string
  selected: string | null
  onSelect: (date: string) => void
}) {
  return (
    <div className="grid grid-cols-7 border border-border bg-card">
      {[...'일월화수목금토'].map((day) => (
        <span key={day} className="border-b border-border py-1.5 text-center text-caption text-muted-foreground">
          {day}
        </span>
      ))}
      {monthCells(month).map((date, index) => {
        if (!date) return <span key={index} className="border-b border-border" />
        const list = eventsOn(events, date)
        return (
          <div key={date} className="flex min-w-0 flex-col border-b border-border md:min-h-26 md:border-l md:p-1.5">
            <button
              type="button"
              aria-label={`${formatDay(date)}${list.length ? `, 일정 ${list.length}개` : ''}`}
              aria-pressed={selected === date}
              onClick={() => onSelect(date)}
              className="flex h-13 flex-col items-center justify-center gap-1 md:pointer-events-none md:h-auto md:items-start"
            >
              <span
                className={cn(
                  'flex size-7 items-center justify-center text-label',
                  date === today && 'border border-primary font-bold',
                  selected === date && 'bg-primary font-bold text-primary-foreground md:bg-transparent md:text-foreground',
                )}
              >
                {Number(date.slice(8))}
              </span>
              <span className="flex h-1.5 gap-0.5 md:hidden">
                {list.slice(0, 3).map((e) => (
                  <span key={e.id} className={cn('size-1.5', e.isTarget ? 'bg-highlight' : 'bg-muted-foreground')} />
                ))}
              </span>
            </button>
            <div className="hidden flex-col gap-1 pt-1 md:flex">
              {list.map((e) => (
                <Link
                  key={e.id}
                  to={`/schedule/${e.id}`}
                  className={cn(
                    'truncate border-l-3 bg-muted px-1.5 py-0.5 text-caption',
                    e.isTarget ? 'border-highlight' : 'border-muted-foreground text-muted-foreground',
                  )}
                >
                  {toKstParts(e.startsAt).date === date && !isAllDay(e) && `${toKstParts(e.startsAt).time} `}
                  {e.title}
                </Link>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
