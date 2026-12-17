import { isAllDay } from '@gentle-brothers/shared'
import { useState } from 'react'
import type { EventListItem } from '@gentle-brothers/shared'
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { Link } from 'react-router'
import { EventBadge } from '@/features/events/EventBadge'
import { EVENT_TYPE_LABEL, formatDay, toKstParts, VOTE_LABEL } from '@/features/events/labels'
import { VoteSegment } from '@/features/events/VoteSegment'
import { cn } from '@/lib/utils'

/** 펼쳤을 때 보여 주는 수. 나머지는 일정 탭에서 본다. */
const LIMIT = 3

const Chevron = ({ open }: { open: boolean }) => {
  const Icon = open ? ChevronUpIcon : ChevronDownIcon
  return <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
}

/** 접어 두는 일정 묶음. 일정을 눌러야 투표 버튼이 나오고, 화면에서 한 번에 하나만 열린다. */
export function EventGroup({
  title,
  events,
  showType,
  openId,
  onOpen,
}: {
  title: string
  events: EventListItem[]
  showType?: boolean
  openId: string | null
  onOpen: (id: string | null) => void
}) {
  // 펼칠 때의 순서를 기억해, 투표해도 줄이 자리를 옮기지 않게 한다.
  const [shownIds, setShownIds] = useState<string[] | null>(null)
  if (events.length === 0) return null
  const unvoted = events.filter((e) => !e.myVote).length
  const open = shownIds !== null

  const toggle = () => {
    onOpen(null)
    setShownIds(
      open
        ? null
        : [...events]
            .sort((a, b) => Number(a.myVote !== null) - Number(b.myVote !== null))
            .slice(0, LIMIT)
            .map((e) => e.id),
    )
  }
  const shown = (shownIds ?? []).flatMap((id) => events.find((e) => e.id === id) ?? [])

  return (
    <section className="border border-border bg-card">
      <h2>
        <button type="button" aria-expanded={open} onClick={toggle} className="flex h-14 w-full items-center gap-2 px-4 text-left">
          <span className="text-body font-bold">{title}</span>
          <span className="text-caption text-muted-foreground">{events.length}건</span>
          <span className={cn('ml-auto text-caption', unvoted ? 'font-bold text-destructive' : 'text-muted-foreground')}>
            {unvoted ? `미투표 ${unvoted}` : '모두 투표했어요'}
          </span>
          <Chevron open={open} />
        </button>
      </h2>
      {open && (
        <ul className="px-4">
          {shown.map((event) => {
            const at = toKstParts(event.startsAt)
            const expanded = openId === event.id
            return (
              <li key={event.id} className="border-t border-border">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => onOpen(expanded ? null : event.id)}
                  className="flex w-full items-center gap-3 py-3 text-left"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-caption text-muted-foreground">
                      {formatDay(at.date)} {isAllDay(event) ? '종일' : at.time} · {event.venue.name}
                    </span>
                    <span className="flex items-center gap-1.5 text-body font-bold">
                      {showType && <EventBadge tone="highlight">{EVENT_TYPE_LABEL[event.type]}</EventBadge>}
                      {event.title}
                    </span>
                  </span>
                  <span className={cn('text-caption font-bold whitespace-nowrap', event.myVote ? 'text-highlight-text' : 'text-destructive')}>
                    {event.myVote ? VOTE_LABEL[event.myVote] : '미투표'}
                  </span>
                  <Chevron open={expanded} />
                </button>
                {expanded && (
                  <div className="flex flex-col gap-1 pb-2">
                    <VoteSegment eventId={event.id} value={event.myVote} />
                    <Link
                      to={`/schedule/${event.id}`}
                      className="flex min-h-11 items-center justify-end text-caption font-bold text-highlight-text"
                    >
                      자세히 보기 →
                    </Link>
                  </div>
                )}
              </li>
            )
          })}
          {events.length > LIMIT && (
            <li className="border-t border-border">
              <Link to="/schedule" className="flex h-12 items-center justify-center text-label font-bold text-highlight-text">
                일정에서 {events.length - LIMIT}건 더 보기 →
              </Link>
            </li>
          )}
        </ul>
      )}
    </section>
  )
}
