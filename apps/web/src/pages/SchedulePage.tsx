import { useEffect } from 'react'
import type { EventListItem } from '@gentle-brothers/shared'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { isStaffRole } from '@/app/navItems'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMe } from '@/features/auth/hooks'
import { EventCard } from '@/features/events/EventCard'
import { useEventFormOptions, useEvents } from '@/features/events/hooks'
import { formatDay } from '@/features/events/labels'
import { MonthCalendar } from '@/features/events/MonthCalendar'
import { SCHEDULE_SEARCH_KEY, eventsOn, monthRange, shiftMonth, todayKst } from '@/features/events/month'
import { cn } from '@/lib/utils'

function Section({ title, events, past }: { title: string; events: EventListItem[]; past: boolean }) {
  if (events.length === 0) return null
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-body font-bold">
        {title}
        <span className="ml-2 text-caption font-normal text-muted-foreground">{events.length}</span>
      </h2>
      <ul className="flex flex-col gap-3">
        {events.map((event) => (
          <li key={event.id}>
            <EventCard event={event} past={past} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** 일정 탭 (EVT-01). 보는 탭, 달, 고른 날짜는 주소에 담아 상세에서 돌아와도 그대로다. */
export function SchedulePage() {
  const [params, setParams] = useSearchParams()
  const today = todayKst()
  const view = params.get('view') === 'calendar' ? 'calendar' : 'list'
  // 상세의 '일정으로'가 보던 달과 탭으로 돌아올 수 있게 남긴다.
  const search = params.size ? `?${params}` : ''
  useEffect(() => sessionStorage.setItem(SCHEDULE_SEARCH_KEY, search), [search])
  const asked = params.get('month')
  const month = asked && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : today.slice(0, 7)
  // 고른 날짜가 없으면 이번 달은 오늘
  const day = params.get('day')
  const selected = day?.startsWith(month) ? day : today.startsWith(month) ? today : null

  const { from, to } = monthRange(month)
  const events = useEvents(from, to)
  const { data: me } = useMe()
  const options = useEventFormOptions()
  const manager = Boolean(options.data && (options.data.canCreateAll || options.data.canCreateParts))
  const notice = (useLocation().state as { notice?: string } | null)?.notice

  const update = (next: Record<string, string>) =>
    setParams({ view, month, ...(day ? { day } : {}), ...next }, { replace: true })

  const now = Date.now()
  const list = events.data ?? []
  const isPast = (e: EventListItem) => Date.parse(e.endsAt) < now
  const upcoming = list.filter((e) => !isPast(e))
  const past = list.filter(isPast).reverse()
  const onDay = selected ? eventsOn(list, selected) : []
  const [year, monthNo] = month.split('-').map(Number)

  return (
    <div className={cn('mx-auto w-full', isStaffRole(me?.role) ? 'max-w-5xl' : 'max-w-xl')}>
      <PageHeader
        title="일정"
        description="다가오는 모임을 확인해요."
        action={
          manager ? (
            <div className="hidden md:block">
              <Button nativeButton={false} render={<Link to="/schedule/new" />}>
                일정 만들기
              </Button>
            </div>
          ) : undefined
        }
      />
      <div className="flex flex-col gap-3 px-5 pb-10">
        {manager && (
          <Button size="lg" className="w-full md:hidden" nativeButton={false} render={<Link to="/schedule/new" />}>
            일정 만들기
          </Button>
        )}
        {notice && (
          <p role="status" className="border border-highlight bg-card px-4 py-3 text-label">
            {notice}
          </p>
        )}
        <Tabs className="gap-3" value={view} onValueChange={(value) => update({ view: String(value) })}>
          <TabsList variant="line">
            <TabsTrigger value="list">목록</TabsTrigger>
            <TabsTrigger value="calendar">달력</TabsTrigger>
          </TabsList>

          <div className="flex items-center justify-between gap-3 md:w-80">
            <Button variant="outline" size="icon" aria-label="이전 달" onClick={() => update({ month: shiftMonth(month, -1) })}>
              <ChevronLeft />
            </Button>
            <span className="text-heading" aria-live="polite">
              {year}년 {monthNo}월
            </span>
            <Button variant="outline" size="icon" aria-label="다음 달" onClick={() => update({ month: shiftMonth(month, 1) })}>
              <ChevronRight />
            </Button>
          </div>

          {events.isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
          {events.isError && (
            <div className="flex flex-col items-start gap-2">
              <p role="alert" className="text-label text-destructive">일정을 불러오지 못했어요.</p>
              <Button variant="outline" onClick={() => events.refetch()}>
                다시 불러오기
              </Button>
            </div>
          )}

          <TabsContent value="list" className="flex flex-col gap-4">
            {events.data?.length === 0 && (
              <p className="border border-border bg-card px-4 py-7 text-center text-label font-normal text-muted-foreground">
                아직 일정이 없어요
              </p>
            )}
            <Section title="다가오는 일정" events={upcoming} past={false} />
            <Section title="지난 일정" events={past} past />
          </TabsContent>

          <TabsContent value="calendar" className="flex flex-col gap-4">
            <MonthCalendar
              month={month}
              events={list}
              today={today}
              selected={selected}
              onSelect={(date) => update({ day: date })}
            />
            {selected && events.data && (
              <div className="flex flex-col gap-3 md:hidden">
                <h2 className="text-body font-bold">{formatDay(selected)}</h2>
                {onDay.length === 0 && (
                  <p className="text-label font-normal text-muted-foreground">이 날은 일정이 없어요.</p>
                )}
                {onDay.map((event) => (
                  <EventCard key={event.id} event={event} past={isPast(event)} />
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
