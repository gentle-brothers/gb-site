import type { EventDetailDto } from '@gentle-brothers/shared'
import { FormCard } from '@/features/registration/FormCard'
import { hasMusic, MusicBody } from './MusicSection'

/** 안내할 내용(메모, 연습곡)이 있는지 */
export const hasInfo = (event: EventDetailDto) => Boolean(event.memo) || hasMusic(event)

/** 안내: 메모와 연습곡 */
export function InfoCard({ event }: { event: EventDetailDto }) {
  return (
    <FormCard title="안내">
      {event.memo && (
        <div className="flex flex-col gap-1.5">
          <h3 className="text-caption font-bold text-highlight-text">메모</h3>
          <p className="text-label font-normal whitespace-pre-line">{event.memo}</p>
        </div>
      )}
      {event.memo && hasMusic(event) && <hr className="border-border" />}
      <MusicBody event={event} />
    </FormCard>
  )
}
