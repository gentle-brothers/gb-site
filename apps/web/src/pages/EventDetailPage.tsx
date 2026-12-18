import { SCHEDULE_SEARCH_KEY } from '@/features/events/month'
import { AttendanceDock } from '@/features/attendance/AttendanceDock'
import { useNow } from '@/features/attendance/hooks'
import { showsDock } from '@/features/attendance/state'
import type { EventDetailDto } from '@gentle-brothers/shared'
import { Link, useNavigate, useParams } from 'react-router'
import { isStaffRole } from '@/app/navItems'
import { Button } from '@/components/ui/button'
import { useMe } from '@/features/auth/hooks'
import { AfterPartyCard } from '@/features/events/AfterPartyCard'
import { EventBadge } from '@/features/events/EventBadge'
import { useEvent } from '@/features/events/hooks'
import { attendanceLabel, EVENT_TYPE_LABEL, formatEventTime, toKstParts } from '@/features/events/labels'
import { MusicSection } from '@/features/events/MusicSection'
import { VenueActions } from '@/features/events/VenueActions'
import { VoteCard } from '@/features/events/VoteCard'
import { VoteStatus } from '@/features/events/VoteStatus'
import { FormCard } from '@/features/registration/FormCard'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 border-t border-border py-2.5">
      <dt className="w-14 shrink-0 text-caption text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-label">{children}</dd>
    </div>
  )
}

/** 1부·2부로 나눈 연습에서 내 출석 기준 */
function MyWindow({ event }: { event: EventDetailDto }) {
  const { mine } = event
  if (!mine) return null
  const { window } = mine
  const late = window && Date.parse(window.startsAt) > Date.parse(event.startsAt)
  const early = window && Date.parse(window.endsAt) < Date.parse(event.endsAt)
  return (
    <div className="border border-l-4 border-highlight bg-card px-4 py-3">
      <p className="text-caption text-muted-foreground">내 출석 기준 ({mine.partName})</p>
      <p className="text-heading">
        {window ? `${toKstParts(window.startsAt).time} ~ ${toKstParts(window.endsAt).time}` : '참석하는 부가 없어요'}
      </p>
      {window && (
        <p className="text-caption text-muted-foreground">
          {late ? '2부부터 참석해요.' : early ? '1부까지만 참석해요.' : '처음부터 끝까지 참석해요.'}
        </p>
      )}
    </div>
  )
}

/** 일정 상세 (EVT-02) */
export function EventDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: me } = useMe()
  const { data: event, isPending, error } = useEvent(id)
  const wide = isStaffRole(me?.role)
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
            <div className="flex flex-col gap-2">
              <span className="flex gap-1.5">
                <EventBadge tone="highlight">{EVENT_TYPE_LABEL[event.type]}</EventBadge>
                {!event.isTarget && <EventBadge>대상 아님</EventBadge>}
                {event.myAttendance && <EventBadge tone="highlight">{attendanceLabel(event.myAttendance, event.endsAt)}</EventBadge>}
              </span>
              <h1 className="text-title">{event.title}</h1>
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
          <VoteCard event={event} />
          <MyWindow event={event} />
          <div className={cn('grid gap-3', wide && 'md:grid-cols-2 md:items-start')}>
            <div className="flex min-w-0 flex-col gap-3">
              <VoteStatus event={event} />
              <FormCard title="일시와 장소">
                <dl>
                  <Row label="일시">{formatEventTime(event)}</Row>
                  <Row label="장소">
                    {event.venue.name}
                    <span className="block text-caption font-normal text-muted-foreground">{event.venue.address}</span>
                  </Row>
                  <Row label="대상">
                    {event.targetScope === 'ALL' ? '전체 단원' : event.parts.map((p) => p.name).join(', ')}
                  </Row>
                  {event.countsAttendance && <Row label="출석">출석 점수에 반영해요</Row>}
                </dl>
                <VenueActions venue={event.venue} />
              </FormCard>
              {event.memo && (
                <FormCard title="메모">
                  <p className="text-label font-normal whitespace-pre-line">{event.memo}</p>
                </FormCard>
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              <MusicSection event={event} />
              <AfterPartyCard key={event.id} event={event} />
            </div>
          </div>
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
