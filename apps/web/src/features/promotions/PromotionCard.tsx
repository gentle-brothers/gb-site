import { Link } from 'react-router'
import { usePromotions } from './hooks'

/** 운영진 홈의 정단원 전환 카드. 처리할 제안이 있을 때만 나온다. */
export function PromotionCard() {
  const { data } = usePromotions()
  const [first, ...rest] = data?.suggested ?? []
  if (!first) return null
  return (
    <Link to="/staff/promotions" className="flex items-center justify-between gap-3 border border-l-4 border-highlight bg-card px-4 py-3">
      <span>
        <b className="block text-body">
          정단원 전환 제안 · {first.name}
          {rest.length > 0 && ` 외 ${rest.length}명`}
        </b>
        <span className="text-caption text-muted-foreground">연습 {data!.required}회 출석을 채웠어요</span>
      </span>
      <span className="text-label font-bold text-highlight-text">보기 →</span>
    </Link>
  )
}
