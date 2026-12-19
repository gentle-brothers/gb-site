import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ApprovalCard } from '@/features/attendance/ApprovalCard'
import { PromotionCard } from '@/features/promotions/PromotionCard'
import { AttendanceDock } from '@/features/attendance/AttendanceDock'
import { showsDock } from '@/features/attendance/state'
import { useNow } from '@/features/attendance/hooks'
import { MemberAvatar } from '@/components/MemberAvatar'
import { meLabel } from '@/features/auth/api'
import { useMe } from '@/features/auth/hooks'
import { NotificationPrompt } from '@/features/notifications/NotificationPrompt'
import { useEvent, useEvents } from '@/features/events/hooks'
import { monthRange, shiftMonth, todayKst } from '@/features/events/month'
import { EventGroup } from '@/features/home/EventGroup'
import { HomeNoticeCard } from '@/features/home/HomeNoticeCard'
import { HomeHero } from '@/features/home/HomeHero'
import { pickHome } from '@/features/home/pick'
import { isStaffRole } from '@/app/navItems'
import { cn } from '@/lib/utils'

/** 홈 (HOME-01, ATT-01). 오늘 또는 다음 모임의 투표와 입장 버튼을 먼저 보여 주고, 나머지는 접어 둔다. */
export function HomePage() {
  const { data: me } = useMe()
  // 오늘부터 여섯 달. 시각을 넣지 않아 조회 키가 하루 동안 같다.
  const today = todayKst()
  const events = useEvents(`${today}T00:00:00+09:00`, monthRange(shiftMonth(today.slice(0, 7), 6)).to)
  const now = useNow()
  const { hero, isToday, rehearsals, others } = pickHome(events.data ?? [], now)
  const detail = useEvent(hero?.id)
  const [openId, setOpenId] = useState<string | null>(null)
  const showDock = !!detail.data && (isToday || showsDock(detail.data, now))

  // PC(md 이상)는 가운데 정렬한 두 열이다: 왼쪽에 지금 모임과 다른 모임, 오른쪽에 입장 버튼과 알림 카드.
  // 휴대폰은 위에서 아래로 한 줄이고 입장 버튼이 하단 탭 위에 붙는다.
  return (
    <div className="flex min-h-[calc(100dvh-4rem-1px-env(safe-area-inset-bottom))] flex-col md:grid md:min-h-0 md:grid-cols-[minmax(0,44rem)_auto] md:content-start md:justify-center md:items-start md:gap-y-4 md:px-6 md:py-8">
      <section className="bg-hero px-5 pb-5 text-hero-foreground md:col-start-1 md:row-start-1 md:border md:border-hero md:px-8 md:pb-8">
        <div className="flex h-14 items-center justify-between text-caption text-hero-muted md:justify-end">
          <span className="font-semibold tracking-widest md:hidden">GENTLE BROTHERS</span>
          <span className="flex items-center gap-2">
            {me && <MemberAvatar name={me.name} url={me.avatarUrl} size="sm" />}
            {meLabel(me)}
          </span>
        </div>
        {hero ? (
          <HomeHero event={hero} detail={detail.data} isToday={isToday} />
        ) : (
          <h1 className="mt-4 text-title">{me?.name}님, 안녕하세요</h1>
        )}
      </section>

      {/* flex-1: 내용이 짧아도 입장 버튼이 하단 탭 바로 위까지 내려가게 남는 높이를 차지한다. */}
      <div className="flex flex-1 flex-col md:contents">
        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 px-5 pt-4 pb-5 md:contents">
          <div className={cn('flex flex-col gap-3 empty:hidden md:col-start-2 md:ml-6 md:w-88', showDock ? 'md:row-start-2' : 'md:row-start-1')}>
            {me?.isPartLeader && <ApprovalCard />}
            {isStaffRole(me?.role) && <PromotionCard />}
            <NotificationPrompt title="알림을 켜 주세요" description="투표를 잊지 않게, 연습 시작 전에 알려 드려요." dismissible />
          </div>
          <div className="flex flex-col gap-3 md:col-start-1 md:row-start-2 md:row-span-2">
            {events.isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
            {(events.isError || detail.isError) && (
              <div className="flex flex-col items-start gap-2">
                <p role="alert" className="text-label text-destructive">일정을 불러오지 못했어요.</p>
                <Button variant="outline" onClick={() => (events.isError ? events.refetch() : detail.refetch())}>
                  다시 불러오기
                </Button>
              </div>
            )}
            {events.data && !hero && (
              <p className="border border-border bg-card px-4 py-7 text-center text-label font-normal text-muted-foreground">
                다가오는 모임이 없어요
              </p>
            )}
            <HomeNoticeCard />
            <EventGroup title="다른 연습" events={rehearsals} openId={openId} onOpen={setOpenId} />
            <EventGroup title="연주회 · MT" events={others} showType openId={openId} onOpen={setOpenId} />
          </div>
        </div>
        {detail.data && showDock && (
          <AttendanceDock
            key={detail.data.id}
            event={detail.data}
            className="sticky bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] z-10 md:static md:col-start-2 md:row-start-1 md:ml-6 md:w-88 md:border md:p-4"
          />
        )}
      </div>
    </div>
  )
}
