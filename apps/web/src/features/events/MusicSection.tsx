import type { EventDetailDto, PieceDto } from '@gentle-brothers/shared'
import { cn } from '@/lib/utils'
import { EventBadge } from './EventBadge'
import { toKstParts } from './labels'

interface Music {
  runThrough: boolean
  pieceIds: string[]
}

/** 고른 곡을 공연의 1부, 2부로 묶어 보여 준다. */
function Pieces({ all, music }: { all: PieceDto[]; music: Music }) {
  const chosen = music.runThrough ? all : all.filter((p) => music.pieceIds.includes(p.id))
  return (
    <div className="flex flex-col gap-2">
      {music.runThrough && <EventBadge tone="highlight">런쓰루</EventBadge>}
      {chosen.length === 0 && <p className="text-label font-normal text-muted-foreground">아직 등록된 곡이 없어요.</p>}
      {[1, 2].map((half) => {
        const pieces = chosen.filter((p) => p.half === half)
        if (pieces.length === 0) return null
        return (
          <div key={half} className="flex flex-col gap-1">
            <span className="text-caption font-semibold text-muted-foreground">공연 {half}부</span>
            <ul className="border border-border">
              {pieces.map((piece) => (
                <li key={piece.id} className="flex justify-between gap-3 border-b border-border px-3 py-2 last:border-b-0">
                  <span className="text-label">{piece.title}</span>
                  <span className="text-caption whitespace-nowrap text-muted-foreground">{piece.composer}</span>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </div>
  )
}

/** 연습곡이 있는 일정인지 */
export const hasMusic = ({ concert, split }: EventDetailDto) => Boolean(concert || split)

/** 연습곡. 안내 카드 안에 들어간다. */
export function MusicBody({ event }: { event: EventDetailDto }) {
  const { concert, split, segmentLabels, mine } = event
  if (!concert && !split) return null
  const at = (iso: string) => toKstParts(iso).time

  const segments = split && [
    { name: '1부', from: event.startsAt, to: split.secondStartsAt, who: segmentLabels?.first, music: split.first },
    { name: '2부', from: split.secondStartsAt, to: event.endsAt, who: segmentLabels?.second, music: split.second },
  ]
  /** 내 출석 기준과 겹치는 부 */
  const attends = (from: string, to: string) =>
    Boolean(mine?.window && Date.parse(mine.window.startsAt) < Date.parse(to) && Date.parse(mine.window.endsAt) > Date.parse(from))

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-caption font-bold text-highlight-text">연습곡</h3>
      {concert && <p className="text-caption text-muted-foreground">{concert.name}</p>}
      {segments ? (
        segments.map((segment) => (
          <section
            key={segment.name}
            className={cn('flex flex-col gap-2 border border-l-3 border-border p-3', attends(segment.from, segment.to) && 'border-l-highlight')}
          >
            <h3 className="flex justify-between gap-3 text-body font-bold">
              <span>
                {segment.name} · {segment.who}
              </span>
              <span className="text-caption font-normal whitespace-nowrap text-muted-foreground">
                {at(segment.from)} ~ {at(segment.to)}
              </span>
            </h3>
            {concert && <Pieces all={concert.pieces} music={segment.music} />}
          </section>
        ))
      ) : (
        <Pieces all={concert!.pieces} music={event} />
      )}
    </div>
  )
}
