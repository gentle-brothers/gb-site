import { useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const PAGE = 12

/**
 * 연도 12개를 한 화면에 보여 주고 하나를 고른다. `min`보다 이른 연도는 아예 보이지 않고,
 * `max`보다 늦은 연도(미래)는 보이지만 고를 수 없다.
 */
export function YearGrid({
  value,
  min,
  max,
  onPick,
}: {
  value: number | null
  min: number
  max: number
  onPick: (year: number) => void
}) {
  const lastPage = Math.floor((max - min) / PAGE)
  const [page, setPage] = useState(() =>
    Math.min(lastPage, Math.max(0, Math.floor(((value ?? max) - min) / PAGE))),
  )
  const first = min + page * PAGE
  const years = Array.from({ length: PAGE }, (_, i) => first + i)

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="이전 연도 목록"
          disabled={page === 0}
          onClick={() => setPage(page - 1)}
        >
          <ChevronLeft aria-hidden />
        </Button>
        <span className="text-label">
          {first} – {first + PAGE - 1}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="다음 연도 목록"
          disabled={page >= lastPage}
          onClick={() => setPage(page + 1)}
        >
          <ChevronRight aria-hidden />
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {years.map((year) => (
          <Button
            key={year}
            type="button"
            variant={year === value ? 'default' : 'ghost'}
            disabled={year > max}
            aria-pressed={year === value}
            className={cn('font-normal', year === value && 'font-semibold')}
            onClick={() => onPick(year)}
          >
            {year}년
          </Button>
        ))}
      </div>
    </div>
  )
}

/** 12개월 중 하나를 고른다. `isDisabled`가 참인 달은 보이지만 고를 수 없다. */
export function MonthGrid({
  value,
  isDisabled,
  onPick,
}: {
  value: number | null
  isDisabled: (month: number) => boolean
  onPick: (month: number) => void
}) {
  return (
    <div className="grid grid-cols-3 gap-1">
      {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => (
        <Button
          key={month}
          type="button"
          variant={month === value ? 'default' : 'ghost'}
          disabled={isDisabled(month)}
          aria-pressed={month === value}
          className={cn('font-normal', month === value && 'font-semibold')}
          onClick={() => onPick(month)}
        >
          {month}월
        </Button>
      ))}
    </div>
  )
}

/** 연도, 월 선택 화면 위쪽의 제목 줄. 제목을 누르면 한 단계 위(연도 목록)로 간다. */
export function PickerHeader({
  title,
  onTitle,
  onPrev,
  onNext,
  prevDisabled,
  nextDisabled,
}: {
  title: string
  onTitle?: () => void
  onPrev?: () => void
  onNext?: () => void
  prevDisabled?: boolean
  nextDisabled?: boolean
}) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <Button type="button" variant="ghost" size="icon" aria-label="이전" disabled={prevDisabled} onClick={onPrev}>
        <ChevronsLeft aria-hidden />
      </Button>
      <Button type="button" variant="ghost" className="font-bold" onClick={onTitle} disabled={!onTitle}>
        {title}
      </Button>
      <Button type="button" variant="ghost" size="icon" aria-label="다음" disabled={nextDisabled} onClick={onNext}>
        <ChevronsRight aria-hidden />
      </Button>
    </div>
  )
}
