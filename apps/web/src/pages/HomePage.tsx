import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ApprovalCard } from '@/features/attendance/ApprovalCard'
import { PromotionCard } from '@/features/promotions/PromotionCard'
import { AttendanceDock } from '@/features/attendance/AttendanceDock'
import { showsDock } from '@/features/attendance/state'
import { useNow } from '@/features/attendance/hooks'
import { useMe } from '@/features/auth/hooks'
import { NotificationPrompt } from '@/features/notifications/NotificationPrompt'
import { useEvent, useEvents } from '@/features/events/hooks'
import { monthRange, shiftMonth, todayKst } from '@/features/events/month'
import { EventGroup } from '@/features/home/EventGroup'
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
  // 운영진 PC 화면은 두 단이고 입장 버튼을 아래에 고정하지 않는다.
  const staff = isStaffRole(me?.role)

  return (
    <div className="flex min-h-[calc(100dvh-4rem-1px-env(safe-area-inset-bottom))] flex-col">
      <section className="bg-hero px-5 pb-5 text-hero-foreground">
        <div className="flex h-14 items-center justify-between text-caption text-hero-muted">
          <span className="font-semibold tracking-widest">GENTLE BROTHERS</span>
          <span>{[me?.name && `${me.name}님`, me?.partName].filter(Boolean).join(' · ')}</span>
        </div>
        {hero ? (
          <HomeHero event={hero} detail={detail.data} isToday={isToday} />
        ) : (
          <h1 className="mt-4 text-title">{me?.name}님, 안녕하세요</h1>
        )}
      </section>

      <div className={cn('flex flex-1 flex-col', staff && 'md:grid md:grid-cols-2 md:content-start md:items-start md:gap-3 md:py-4')}>
        {/* flex-1: 내용이 짧아도 입장 버튼이 하단 탭 바로 위까지 내려가게 남는 높이를 차지한다. */}
        <div className={cn('mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 px-5 pt-4 pb-5', staff && 'md:order-2 md:p-0')}>
          {me?.isPartLeader && <ApprovalCard />}
          {staff && <PromotionCard />}
          <NotificationPrompt title="알림을 켜 주세요" description="투표를 잊지 않게, 연습 시작 전에 알려 드려요." dismissible />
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
          <EventGroup title="다른 연습" events={rehearsals} openId={openId} onOpen={setOpenId} />
          <EventGroup title="연주회 · MT" events={others} showType openId={openId} onOpen={setOpenId} />
        </div>
        {detail.data && (isToday || showsDock(detail.data, now)) && (
          <AttendanceDock
            key={detail.data.id}
            event={detail.data}
            className={cn(
              'sticky bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] z-10',
              staff && 'md:static md:order-1 md:border md:p-4',
            )}
          />
        )}
      </div>
    </div>
  )
}
