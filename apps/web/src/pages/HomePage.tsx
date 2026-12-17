import type { EventListItem } from '@gentle-brothers/shared'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { useMe } from '@/features/auth/hooks'
import { useEvent, useEvents } from '@/features/events/hooks'
import { formatDay, formatTimeRange, toKstParts, VOTE_LABEL } from '@/features/events/labels'
import { monthRange, shiftMonth, todayKst } from '@/features/events/month'
import { VoteSegment } from '@/features/events/VoteSegment'
import { FormCard } from '@/features/registration/FormCard'

/** 홈에 바로 보여 주는 투표할 일정 수 */
const TODO_LIMIT = 3

function NextEvent({ event }: { event: EventListItem }) {
  const { data: detail } = useEvent(event.id)
  const open = Date.parse(event.startsAt) > Date.now()
  const from = detail?.mine?.window
  return (
    <FormCard title="다음 모임">
      <div className="flex flex-col gap-0.5">
        <span className="text-caption font-semibold text-highlight-text">
          {formatDay(toKstParts(event.startsAt).date)} {formatTimeRange(event)}
        </span>
        <span className="text-heading">{event.title}</span>
        <span className="text-caption text-muted-foreground">
          {event.venue.name}
          {from && ` · 내 출석 ${toKstParts(from.startsAt).time}부터`}
        </span>
      </div>
      {open ? (
        <VoteSegment eventId={event.id} value={event.myVote} />
      ) : (
        <p className="text-label font-normal">
          투표가 마감됐어요. 내 응답: {event.myVote ? VOTE_LABEL[event.myVote] : '미투표'}
        </p>
      )}
      <Link to={`/schedule/${event.id}`} className="flex min-h-11 items-center text-label font-bold text-highlight-text">
        자세히 보기 →
      </Link>
    </FormCard>
  )
}

/** 홈 (HOME-01). 다음 모임과 투표할 일정을 먼저 보여 준다. 입장 버튼은 #43에서 붙인다. */
export function HomePage() {
  const { data: me } = useMe()
  // 오늘부터 여섯 달. 시각을 넣지 않아 조회 키가 하루 동안 같다.
  const today = todayKst()
  const events = useEvents(`${today}T00:00:00+09:00`, monthRange(shiftMonth(today.slice(0, 7), 6)).to)

  const now = Date.now()
  const mine = (events.data ?? []).filter((e) => e.isTarget && Date.parse(e.endsAt) > now)
  const next = mine[0]
  const todo = mine.filter((e) => e !== next && !e.myVote && Date.parse(e.startsAt) > now)

  return (
    <>
      <section className="bg-hero px-5 pb-8 text-hero-foreground">
        <div className="flex h-14 items-center justify-between text-caption text-hero-muted">
          <span className="font-semibold tracking-widest">GENTLE BROTHERS</span>
        </div>
        <p className="mt-5 text-label text-hero-accent">환영해요</p>
        <h1 className="mt-2 text-title">{me?.name}님, 안녕하세요</h1>
      </section>
      <div className="mx-auto flex w-full max-w-xl flex-col gap-3 px-5 pt-4 pb-10">
        {events.isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
        {events.isError && (
          <div className="flex flex-col items-start gap-2">
            <p role="alert" className="text-label text-destructive">일정을 불러오지 못했어요.</p>
            <Button variant="outline" onClick={() => events.refetch()}>
              다시 불러오기
            </Button>
          </div>
        )}
        {events.data && !next && (
          <p className="border border-border bg-card px-4 py-7 text-center text-label font-normal text-muted-foreground">
            다가오는 모임이 없어요
          </p>
        )}
        {next && <NextEvent event={next} />}
        {todo.length > 0 && (
          <FormCard title="투표할 일정" note={`${todo.length}건`}>
            <ul className="flex flex-col gap-4">
              {todo.slice(0, TODO_LIMIT).map((event) => (
                <li key={event.id} className="flex flex-col gap-2 border-t border-border pt-3">
                  <Link to={`/schedule/${event.id}`} className="flex min-h-11 flex-col justify-center">
                    <span className="text-caption text-muted-foreground">
                      {formatDay(toKstParts(event.startsAt).date)} {toKstParts(event.startsAt).time}
                    </span>
                    <span className="text-body font-bold">{event.title}</span>
                  </Link>
                  <VoteSegment eventId={event.id} value={event.myVote} />
                </li>
              ))}
            </ul>
            {todo.length > TODO_LIMIT && (
              <Button variant="outline" nativeButton={false} render={<Link to="/schedule" />}>
                일정에서 더 보기
              </Button>
            )}
          </FormCard>
        )}
      </div>
    </>
  )
}
