import { SCHEDULE_SEARCH_KEY } from '@/features/events/month'
import { AttendanceDock } from '@/features/attendance/AttendanceDock'
import { useNow } from '@/features/attendance/hooks'
import { showsDock } from '@/features/attendance/state'
import type { EventDetailDto } from '@gentle-brothers/shared'
import { Link, useNavigate, useParams } from 'react-router'
import { isStaffRole } from '@/app/navItems'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMe } from '@/features/auth/hooks'
import { AfterPartyRoster } from '@/features/events/AfterPartyRoster'
import { EventBadge } from '@/features/events/EventBadge'
import { useEvent } from '@/features/events/hooks'
import { hasInfo, InfoCard } from '@/features/events/InfoCard'
import { attendanceLabel, EVENT_TYPE_LABEL, formatEventTime, toKstParts } from '@/features/events/labels'
import { MyResponse } from '@/features/events/MyResponse'
import { PlaceCard } from '@/features/events/PlaceCard'
import { VoteStatus } from '@/features/events/VoteStatus'
import { ApiError } from '@/lib/api'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { cn } from '@/lib/utils'

/** 탭 이름 옆의 점. 놓치기 쉬운 내용이 있다는 표시 */
const Dot = () => (
  <>
    <span aria-hidden className="size-1.5 rounded-full bg-destructive" />
    <span className="sr-only">(확인할 내용 있음)</span>
  </>
)

/** 운영진이 알림을 보낼 수 있는 미응답자가 있는지 */
const hasWaiting = (event: EventDetailDto) =>
  (event.voteNudge !== null && event.votes.none > 0) || (event.afterPartyStatus?.nudge?.waiting ?? 0) > 0

/** 제목 아래 한 줄 요약: 모임 일시·장소, 뒤풀이 시각·장소 */
function Summary({ event }: { event: EventDetailDto }) {
  const party = event.afterParty
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-label">
        {formatEventTime(event)} · {event.venue.name}
      </p>
      {party && (
        <p className="text-label font-normal text-muted-foreground">
          뒤풀이 {toKstParts(party.startsAt).time}
          {party.place && ` · ${party.place.name}`}
        </p>
      )}
    </div>
  )
}

/** 현황: 모임 참석 투표와 뒤풀이 */
function Status({ event }: { event: EventDetailDto }) {
  return (
    <>
      <VoteStatus event={event} />
      <AfterPartyRoster event={event} />
    </>
  )
}

/**
 * 일정 상세 (EVT-02).
 * 위쪽(제목, 요약, 내 응답)은 항상 보이고, 휴대폰에서는 장소, 안내, 현황을 탭으로 나눈다.
 * 운영진이 넓은 화면에서 볼 때는 탭 없이 두 열로 모두 펼친다.
 */
export function EventDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: me } = useMe()
  const { data: event, isPending, error } = useEvent(id)
  const wide = isStaffRole(me?.role)
  const desktop = useMediaQuery('(min-width: 768px)')
  const now = useNow()

  return (
    <div className={cn('mx-auto flex w-full flex-col gap-3 px-5 pt-4 pb-10', wide ? 'max-w-5xl' : 'max-w-xl')}>
      {/* 어디에서 들어왔든 목록으로 간다. 보던 달과 탭은 남겨 둔다. */}
      <Button
        variant="ghost"
        className="self-start"
        onClick={() => navigate(`/schedule${sessionStorage.getItem(SCHEDULE_SEARCH_KEY) ?? ''}`)}
      >
        ← 일정으로
      </Button>
      {isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
      {error && (
        <p role="alert" className="text-label text-destructive">
          {error instanceof ApiError && error.status < 500 ? error.message : '일정을 불러오지 못했어요.'}
        </p>
      )}
      {event && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-start gap-2">
                <span className="flex h-9 items-center">
                  <EventBadge tone="highlight">{EVENT_TYPE_LABEL[event.type]}</EventBadge>
                </span>
                <h1 className="min-w-0 text-title break-words">{event.title}</h1>
              </div>
              {(!event.isTarget || event.myAttendance) && (
                <span className="flex gap-1.5">
                  {!event.isTarget && <EventBadge>대상 아님</EventBadge>}
                  {event.myAttendance && (
                    <EventBadge tone="highlight">{attendanceLabel(event.myAttendance, event.endsAt)}</EventBadge>
                  )}
                </span>
              )}
              <Summary event={event} />
            </div>
            {event.canManage && (
              <Button
                className="w-full md:w-auto"
                nativeButton={false}
                render={<Link to={`/schedule/${event.id}/edit`} />}
              >
                수정하기
              </Button>
            )}
          </div>
          {event.canViewAttendance && (
            <Button
              variant="outline"
              className="w-full"
              nativeButton={false}
              render={<Link to={`/schedule/${event.id}/attendance`} />}
            >
              출석 현황 보기
            </Button>
          )}
          <MyResponse event={event} />
          {wide && desktop ? (
            <div className="grid gap-3 md:grid-cols-2 md:items-start">
              <div className="flex min-w-0 flex-col gap-3">
                <PlaceCard event={event} />
                {hasInfo(event) && <InfoCard event={event} />}
              </div>
              <div className="flex min-w-0 flex-col gap-3">
                <Status event={event} />
              </div>
            </div>
          ) : (
            <Tabs key={event.id} defaultValue="place" className="gap-3">
              <TabsList variant="line">
                <TabsTrigger value="place">장소</TabsTrigger>
                {hasInfo(event) && (
                  <TabsTrigger value="info">
                    안내
                    {event.memo && <Dot />}
                  </TabsTrigger>
                )}
                <TabsTrigger value="status">
                  현황
                  {hasWaiting(event) && <Dot />}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="place" className="flex flex-col gap-3">
                <PlaceCard event={event} />
              </TabsContent>
              {hasInfo(event) && (
                <TabsContent value="info" className="flex flex-col gap-3">
                  <InfoCard event={event} />
                </TabsContent>
              )}
              <TabsContent value="status" className="flex flex-col gap-3">
                <Status event={event} />
              </TabsContent>
            </Tabs>
          )}
        </>
      )}
      {event && showsDock(event, now) && (
        <AttendanceDock
          key={event.id}
          event={event}
          className="sticky bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] z-10 -mx-5 -mb-10"
        />
      )}
    </div>
  )
}
