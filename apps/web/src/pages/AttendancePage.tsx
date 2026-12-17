import { useState } from 'react'
import type { MyAttendanceDto } from '@gentle-brothers/shared'
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { Link } from 'react-router'
import { isStaffRole } from '@/app/navItems'
import { Button } from '@/components/ui/button'
import { useMyAttendance } from '@/features/attendance/hooks'
import { MonthSection } from '@/features/attendance/MonthSection'
import { Figures } from '@/features/attendance/summary'
import { useMe } from '@/features/auth/hooks'
import { todayKst } from '@/features/events/month'
import { cn } from '@/lib/utils'

const COUNTS: { key: keyof MyAttendanceDto['summary']['counts']; label: string; tone: string }[] = [
  { key: 'PRESENT', label: '출석', tone: 'text-status-present' },
  { key: 'LATE', label: '지각', tone: 'text-status-late' },
  { key: 'EARLY_LEAVE', label: '조퇴', tone: 'text-status-early' },
  { key: 'LATE_AND_EARLY_LEAVE', label: '지각·조퇴', tone: 'text-status-early' },
  { key: 'ABSENT', label: '결석', tone: 'text-muted-foreground' },
]

/** 내 출석 기록과 점수 (ATT-03) */
export function AttendancePage() {
  const { data: me } = useMe()
  const thisYear = Number(todayKst().slice(0, 4))
  const [year, setYear] = useState(thisYear)
  const records = useMyAttendance(year === thisYear ? undefined : year)
  // 고르기 전에는 가장 최근 달만 펼친다.
  const [toggled, setToggled] = useState<Record<number, boolean>>({})
  const data = records.data
  const staff = isStaffRole(me?.role)

  const move = (step: number) => {
    setYear(year + step)
    setToggled({})
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-3 px-5 pt-2 pb-10 md:max-w-4xl">
      <Link to="/me" className="flex min-h-11 items-center self-start text-label">
        ← 내 정보
      </Link>
      <h1 className="text-title">출석 기록</h1>
      <div className="flex items-center justify-between">
        <Button variant="outline" size="icon" aria-label="이전 해" disabled={!data || year <= data.firstYear} onClick={() => move(-1)}>
          <ChevronLeftIcon />
        </Button>
        <b className="text-heading">{year}년</b>
        <Button variant="outline" size="icon" aria-label="다음 해" disabled={year >= thisYear} onClick={() => move(1)}>
          <ChevronRightIcon />
        </Button>
      </div>

      {records.isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
      {records.isError && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="text-label text-destructive">출석 기록을 불러오지 못했어요.</p>
          <Button variant="outline" onClick={() => records.refetch()}>
            다시 불러오기
          </Button>
        </div>
      )}
      {data && data.months.length === 0 && (
        <p className="border border-border bg-card px-4 py-7 text-center text-label font-normal text-muted-foreground">
          {year}년에는 출석 기록이 없어요
        </p>
      )}
      {data && data.months.length > 0 && (
        <>
          <section className="flex flex-col gap-3 border border-border bg-card p-4">
            <Figures tally={data.summary} />
            <dl className="grid grid-cols-5 divide-x divide-border border-t border-border pt-2 text-center">
              {COUNTS.map(({ key, label, tone }) => (
                <div key={key} className="py-1">
                  <dt className={cn('text-caption font-bold whitespace-nowrap', tone)}>{label}</dt>
                  <dd className="text-heading">{data.summary.counts[key]}</dd>
                </div>
              ))}
            </dl>
          </section>
          {data.months.map((month, index) => {
            const open = toggled[month.month] ?? index === 0
            return (
              <MonthSection
                key={month.month}
                data={month}
                open={open}
                table={staff}
                onToggle={() => setToggled({ ...toggled, [month.month]: !open })}
              />
            )
          })}
        </>
      )}
    </div>
  )
}
