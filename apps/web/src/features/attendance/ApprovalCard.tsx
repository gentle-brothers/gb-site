import { Link } from 'react-router'
import { useAttendanceRequests } from './hooks'

/** 홈의 파트장 카드. 처리할 신청이 있을 때만 나온다. */
export function ApprovalCard() {
  const { data } = useAttendanceRequests()
  const count = data?.pending.filter((r) => r.canDecide).length
  if (!count) return null
  return (
    <Link to="/attendance-requests" className="flex items-center justify-between gap-3 border border-l-4 border-highlight bg-card px-4 py-3">
      <span>
        <b className="block text-body">승인할 임시 출석 {count}건</b>
        <span className="text-caption text-muted-foreground">{data?.allParts ? '전체 파트' : `${data?.partName} 파트`}</span>
      </span>
      <span className="text-label font-bold text-highlight-text">보기 →</span>
    </Link>
  )
}
