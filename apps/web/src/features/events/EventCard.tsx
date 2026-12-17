import type { EventListItem } from '@gentle-brothers/shared'
import { Link } from 'react-router'
import { cn } from '@/lib/utils'
import { EventBadge } from './EventBadge'
import { attendanceLabel, EVENT_TYPE_LABEL, VOTE_LABEL, formatDay, formatTimeRange, toKstParts } from './labels'

export function EventCard({ event, past }: { event: EventListItem; past: boolean }) {
  const { date } = toKstParts(event.startsAt)
  const weekday = /\((.)\)/.exec(formatDay(date))?.[1]
  return (
    <Link
      to={`/schedule/${event.id}`}
      className={cn('flex min-h-11 border border-border bg-card', (past || !event.isTarget) && 'opacity-60')}
    >
      <span className="flex w-15 shrink-0 flex-col items-center justify-center border-r border-border bg-muted">
        <span className="text-heading">{Number(date.slice(8))}</span>
        <span className="text-caption text-muted-foreground">{weekday}</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 px-3.5 py-3">
        <span className="text-caption font-semibold text-highlight-text">{formatTimeRange(event)}</span>
        <span className="text-body font-bold">{event.title}</span>
        <span className="text-caption text-muted-foreground">
          {EVENT_TYPE_LABEL[event.type]} · {event.venue.name}
        </span>
        <span className="mt-1 flex flex-wrap gap-1.5 empty:hidden">
          {!event.isTarget && <EventBadge>대상 아님</EventBadge>}
          {event.isTarget && event.myAttendance && (
            <EventBadge tone="highlight">{attendanceLabel(event.myAttendance, event.endsAt)}</EventBadge>
          )}
          {event.isTarget && !past && (
            <EventBadge tone={event.myVote === 'ATTEND' ? 'highlight' : 'muted'}>
              {event.myVote ? VOTE_LABEL[event.myVote] : '미투표'}
            </EventBadge>
          )}
          {event.split && !past && <EventBadge tone="highlight">1부·2부</EventBadge>}
        </span>
      </span>
    </Link>
  )
}
