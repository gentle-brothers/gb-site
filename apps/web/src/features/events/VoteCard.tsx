import { isAllDay } from '@gentle-brothers/shared'
import type { EventDetailDto } from '@gentle-brothers/shared'
import { toKstParts, VOTE_LABEL } from './labels'
import { VoteSegment } from './VoteSegment'

/** 상세의 투표 카드. 대상이 아니면 안내만, 시작 뒤에는 내 응답만 보여 준다. */
export function VoteCard({ event }: { event: EventDetailDto }) {
  if (!event.isTarget) {
    return (
      <section className="border border-border bg-muted px-4 py-3">
        <h2 className="text-body font-bold">대상 아님</h2>
        <p className="text-caption text-muted-foreground">이 일정은 투표, 입장, 알림이 없어요.</p>
      </section>
    )
  }
  if (Date.parse(event.startsAt) <= Date.now()) {
    return (
      <section className="border border-border bg-muted px-4 py-3">
        <h2 className="text-body font-bold">투표가 마감됐어요</h2>
        <p className="text-label font-normal">내 응답: {event.myVote ? VOTE_LABEL[event.myVote] : '미투표'}</p>
      </section>
    )
  }
  return (
    <section className="flex flex-col gap-2.5 border border-l-4 border-highlight bg-card p-4">
      <h2 className="text-body font-bold">참석하시나요?</h2>
      <VoteSegment eventId={event.id} value={event.myVote} />
      <p className="text-caption text-muted-foreground">
        {isAllDay(event) ? '전날까지 바꿀 수 있어요.' : `${toKstParts(event.startsAt).time} 시작 전까지 바꿀 수 있어요.`}
      </p>
    </section>
  )
}
