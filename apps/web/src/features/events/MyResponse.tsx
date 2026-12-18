import { isAllDay } from '@gentle-brothers/shared'
import type { EventDetailDto } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { postChatClick } from './api'
import { AfterPartyChoice } from './AfterPartyChoice'
import { toKstParts, VOTE_LABEL } from './labels'
import { VoteSegment } from './VoteSegment'

/** 1부·2부로 나눈 연습에서 내 출석 기준 한 줄 */
function MyWindow({ event }: { event: EventDetailDto }) {
  const { mine } = event
  if (!mine) return null
  const { window } = mine
  const late = window && Date.parse(window.startsAt) > Date.parse(event.startsAt)
  const early = window && Date.parse(window.endsAt) < Date.parse(event.endsAt)
  return (
    <p className="border-t border-border pt-3 text-caption text-muted-foreground">
      내 출석 기준({mine.partName}){' '}
      <b className="text-foreground">
        {window ? `${toKstParts(window.startsAt).time} ~ ${toKstParts(window.endsAt).time}` : '참석하는 부가 없어요'}
      </b>
      {window && ` · ${late ? '2부부터 참석해요.' : early ? '1부까지만 참석해요.' : '처음부터 끝까지 참석해요.'}`}
    </p>
  )
}

/** 뒤풀이 응답과 채팅방 들어가기 */
function PartyResponse({ event }: { event: EventDetailDto }) {
  const { afterParty: party, afterPartyStatus: status } = event
  if (!party || !status || (!status.canRespond && status.myResponse === null)) return null
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-3">
      <h3 className="text-body font-bold">뒤풀이({toKstParts(party.startsAt).time})에도 오시나요?</h3>
      {status.canRespond ? (
        <>
          <AfterPartyChoice eventId={event.id} value={status.myResponse} />
          <p className="text-caption text-muted-foreground">
            {status.myResponse === null ? (
              <b className="text-destructive">아직 응답하지 않았어요.</b>
            ) : (
              <>
                <b className="text-foreground">{status.myResponse ? '참석' : '불참'}</b>으로 응답했어요. 당일까지 바꿀 수 있어요.
              </>
            )}
          </p>
        </>
      ) : (
        <p className="text-label font-normal">
          내 응답: <b>{status.myResponse ? '참석' : '불참'}</b>
        </p>
      )}
      {status.myResponse === true && party.chatUrl && (
        <Button
          nativeButton={false}
          render={
            <a
              href={party.chatUrl}
              target="_blank"
              rel="noreferrer"
              // 열리는 것을 막지 않도록 기록은 따로 보낸다. 실패해도 괜찮다.
              onClick={() => void postChatClick(event.id).catch(() => undefined)}
            />
          }
        >
          채팅방 들어가기
        </Button>
      )}
    </div>
  )
}

/** 내 응답: 모임 참석 투표, 뒤풀이 응답, 내 출석 기준. 상세에서 항상 보이는 영역이다. */
export function MyResponse({ event }: { event: EventDetailDto }) {
  if (!event.isTarget) {
    return (
      <section className="border border-border bg-card px-4 py-3">
        <h2 className="text-body font-bold">대상 아님</h2>
        <p className="text-caption text-muted-foreground">이 일정은 투표, 입장, 알림이 없어요.</p>
      </section>
    )
  }
  const started = Date.parse(event.startsAt) <= Date.now()
  return (
    <section className="flex flex-col gap-3 border border-l-4 border-highlight bg-card p-4">
      {started ? (
        <div>
          <h2 className="text-body font-bold">투표가 마감됐어요</h2>
          <p className="text-label font-normal">내 응답: {event.myVote ? VOTE_LABEL[event.myVote] : '미투표'}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          <h2 className="text-body font-bold">참석하시나요?</h2>
          <VoteSegment eventId={event.id} value={event.myVote} />
          <p className="text-caption text-muted-foreground">
            {isAllDay(event) ? '전날까지 바꿀 수 있어요.' : `${toKstParts(event.startsAt).time} 시작 전까지 바꿀 수 있어요.`}
          </p>
        </div>
      )}
      <PartyResponse event={event} />
      <MyWindow event={event} />
    </section>
  )
}
