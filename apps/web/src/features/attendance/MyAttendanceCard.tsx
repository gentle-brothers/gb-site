import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { useMyAttendance } from './hooks'
import { Figures } from './summary'

/** 내 정보의 올해 출석 요약. 출석 기록 화면으로 들어가는 곳이다. */
export function MyAttendanceCard() {
  const { data, isError } = useMyAttendance()
  return (
    <section className="flex flex-col gap-3 border border-border bg-card p-4">
      <h2 className="text-body font-bold">{data ? `${data.year}년 출석` : '출석'}</h2>
      {data && <Figures tally={data.summary} />}
      {isError && <p className="text-label font-normal text-destructive">출석 요약을 불러오지 못했어요.</p>}
      <Button variant="outline" nativeButton={false} render={<Link to="/attendance" />}>
        출석 기록 보기
      </Button>
    </section>
  )
}
