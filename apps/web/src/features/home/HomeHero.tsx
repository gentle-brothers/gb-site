import { isAllDay } from '@gentle-brothers/shared'
import type { EventDetailDto, EventListItem } from '@gentle-brothers/shared'
import { Link } from 'react-router'
import { formatDay, formatTimeRange, toKstParts, VOTE_LABEL } from '@/features/events/labels'
import { AfterPartyChoice } from '@/features/events/AfterPartyChoice'
import { VoteSegment } from '@/features/events/VoteSegment'
import { EVENT_NOUN } from './pick'

/** 네이비 면의 모임 정보와 그 모임의 투표. 처음부터 보이는 투표 버튼은 여기 하나뿐이다. */
export function HomeHero({
  event,
  detail,
  isToday,
}: {
  event: EventListItem
  detail: EventDetailDto | undefined
  isToday: boolean
}) {
  const started = Date.parse(event.startsAt) <= Date.now()
  const noun = EVENT_NOUN[event.type]
  const mine = detail?.mine?.window
  const vote = event.myVote ? VOTE_LABEL[event.myVote] : null
  const party = detail?.afterParty
  const status = detail?.afterPartyStatus
  return (
    <>
      <div className="mt-2 flex flex-col gap-1.5">
        <p className="text-label text-hero-accent">
          {isToday ? (started ? '진행 중인 ' : '오늘 ') : '다음 '}
          {noun}
        </p>
        <h1 className="text-title">{event.title}</h1>
        <p className="text-body font-bold">
          {formatDay(toKstParts(event.startsAt).date)} {formatTimeRange(event)}
        </p>
        <Link to={`/schedule/${event.id}`} className="flex min-h-11 items-center text-caption text-hero-muted">
          {event.venue.name} · 자세히 보기 →
        </Link>
        {mine && (
          <p className="text-label font-normal">
            내 출석 <b>{formatTimeRange(mine)}</b>
          </p>
        )}
      </div>
      <div className="mt-4 flex flex-col gap-2 border-t border-hero-muted/30 pt-4">
        {started ? (
          <p className="text-label font-normal">
            투표가 마감됐어요. 내 응답: <b>{vote ?? '미투표'}</b>
          </p>
        ) : (
          <>
            <p className="text-body font-bold">이 {noun}에 참석하시나요?</p>
            <VoteSegment eventId={event.id} value={event.myVote} onHero />
            <p className="text-caption text-hero-muted">
              {vote ? (
                <>
                  <b className="text-hero-foreground">{vote}</b>
                  으로 투표했어요.{' '}
                  {isAllDay(event) ? '전날까지 바꿀 수 있어요.' : `${toKstParts(event.startsAt).time} 전까지 바꿀 수 있어요.`}
                </>
              ) : (
                <b className="text-hero-accent">아직 투표하지 않았어요.</b>
              )}
            </p>
          </>
        )}
        {party && status && (status.canRespond || status.myResponse !== null) && (
          <div className="mt-2 flex flex-col gap-1.5 border-t border-hero-muted/30 pt-3">
            <p className="text-label font-bold">뒤풀이({toKstParts(party.startsAt).time})에도 오시나요?</p>
            {status.canRespond ? (
              <>
                <AfterPartyChoice eventId={event.id} value={status.myResponse} onHero />
                <p className="text-caption text-hero-muted">
                  {status.myResponse === null ? (
                    <b className="text-hero-accent">아직 응답하지 않았어요.</b>
                  ) : (
                    <>
                      <b className="text-hero-foreground">{status.myResponse ? '참석' : '불참'}</b>
                      으로 응답했어요. 당일까지 바꿀 수 있어요.
                    </>
                  )}
                </p>
              </>
            ) : (
              <p className="text-label font-normal">
                내 응답: <b>{status.myResponse ? '참석' : '불참'}</b>
              </p>
            )}
          </div>
        )}
      </div>
    </>
  )
}
