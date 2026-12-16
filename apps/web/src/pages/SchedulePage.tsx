import { Link } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { useEventFormOptions, useUpcomingEvents } from '@/features/events/hooks'
import { EVENT_TYPE_LABEL, formatEventTime } from '@/features/events/labels'
import { cn } from '@/lib/utils'

/**
 * 일정 탭. 지금은 일정을 만들고 고칠 수 있는 사람의 임시 목록만 있다.
 * 단원용 월별 목록과 상세는 #39에서 만든다.
 */
export function SchedulePage() {
  const options = useEventFormOptions()
  const manager = Boolean(options.data && (options.data.canCreateAll || options.data.canCreateParts))
  const events = useUpcomingEvents(manager)

  return (
    <div className="mx-auto w-full max-w-xl">
      <PageHeader
        title="일정"
        description={manager ? '다가오는 일정이에요. 눌러서 수정하거나 취소해요.' : '일정 목록은 준비 중이에요.'}
      />
      {manager && (
        <div className="flex flex-col gap-3 px-5 pb-10">
          <Button size="lg" className="w-full" nativeButton={false} render={<Link to="/schedule/new" />}>
            일정 만들기
          </Button>
          {events.isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
          {events.isError && (
            <p role="alert" className="text-label text-destructive">일정을 불러오지 못했어요.</p>
          )}
          {events.data?.length === 0 && (
            <p className="border border-border bg-card p-4 text-label font-normal text-muted-foreground">
              다가오는 일정이 없어요.
            </p>
          )}
          <ul className="flex flex-col gap-3">
            {events.data?.map((event) => (
              <li key={event.id}>
                <Link
                  to={`/schedule/${event.id}`}
                  className={cn('flex min-h-11 flex-col gap-1 border border-border bg-card px-4 py-3.5', event.canceledAt && 'opacity-70')}
                >
                  <span className="text-caption font-semibold text-highlight-text">{formatEventTime(event)}</span>
                  <span className="flex items-center gap-2">
                    <span className={cn('min-w-0 flex-1 text-body font-bold', event.canceledAt && 'line-through')}>
                      {event.title}
                    </span>
                    {event.canceledAt && (
                      <span className="border border-destructive px-1.5 text-caption font-bold text-destructive">
                        취소됨
                      </span>
                    )}
                  </span>
                  <span className="text-caption text-muted-foreground">
                    {EVENT_TYPE_LABEL[event.type]} ·{' '}
                    {event.targetScope === 'ALL' ? '전체' : event.parts.map((p) => p.name).join(', ')} ·{' '}
                    {event.venue.name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
