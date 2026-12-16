import type { EventDto } from '@gentle-brothers/shared'
import { Link, useLocation } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { useEventFormOptions, usePastEvents, useUpcomingEvents } from '@/features/events/hooks'
import { EVENT_TYPE_LABEL, formatEventTime } from '@/features/events/labels'

function EventList({ events }: { events: EventDto[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {events.map((event) => (
        <li key={event.id}>
          <Link
            to={`/schedule/${event.id}`}
            className="flex min-h-11 flex-col gap-1 border border-border bg-card px-4 py-3.5"
          >
            <span className="text-caption font-semibold text-highlight-text">{formatEventTime(event)}</span>
            <span className="text-body font-bold">{event.title}</span>
            <span className="text-caption text-muted-foreground">
              {EVENT_TYPE_LABEL[event.type]} ·{' '}
              {event.targetScope === 'ALL' ? '전체' : event.parts.map((p) => p.name).join(', ')} ·{' '}
              {event.venue.name}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/**
 * 일정 탭. 지금은 일정을 만들고 고칠 수 있는 사람의 임시 목록만 있다.
 * 단원용 월별 목록과 상세는 #39에서 만든다.
 */
export function SchedulePage() {
  const options = useEventFormOptions()
  const manager = Boolean(options.data && (options.data.canCreateAll || options.data.canCreateParts))
  const events = useUpcomingEvents(manager)
  const past = usePastEvents(manager)
  const notice = (useLocation().state as { notice?: string } | null)?.notice

  return (
    <div className="mx-auto w-full max-w-xl">
      <PageHeader
        title="일정"
        description={manager ? '다가오는 일정이에요. 눌러서 수정하거나 삭제해요.' : '일정 목록은 준비 중이에요.'}
      />
      {manager && (
        <div className="flex flex-col gap-3 px-5 pb-10">
          <Button size="lg" className="w-full" nativeButton={false} render={<Link to="/schedule/new" />}>
            일정 만들기
          </Button>
          {notice && (
            <p role="status" className="border border-highlight bg-card px-4 py-3 text-label">
              {notice}
            </p>
          )}
          {events.isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
          {events.isError && (
            <p role="alert" className="text-label text-destructive">일정을 불러오지 못했어요.</p>
          )}
          {events.data?.length === 0 && (
            <p className="border border-border bg-card p-4 text-label font-normal text-muted-foreground">
              다가오는 일정이 없어요.
            </p>
          )}
          <EventList events={events.data ?? []} />
          {past.data && past.data.length > 0 && (
            <>
              <h2 className="pt-4 text-body font-bold">
                지난 일정<span className="ml-2 text-caption font-normal text-muted-foreground">· 최근 순</span>
              </h2>
              <EventList events={past.data} />
            </>
          )}
          {past.isError && (
            <p role="alert" className="text-label text-destructive">지난 일정을 불러오지 못했어요.</p>
          )}
        </div>
      )}
    </div>
  )
}
