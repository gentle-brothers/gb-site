import type { Dispatch, SetStateAction } from 'react'
import { Plus, X } from 'lucide-react'
import { todayKst } from '@gentle-brothers/shared'
import { DatePicker } from '@/components/DatePicker'
import { YearPicker } from '@/components/YearPicker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField, type Errors } from './FormCard'

export interface ScoreDraft {
  year: string
  score: string
}

/** 과거 출석 날짜와 앱 도입 전 연도별 점수 입력. 단원 등록과 단원 수정이 함께 쓴다. */
export function PastRecordFields({
  dates,
  setDates,
  scores,
  setScores,
  errors,
  clearError,
}: {
  dates: string[]
  setDates: Dispatch<SetStateAction<string[]>>
  scores: ScoreDraft[]
  setScores: Dispatch<SetStateAction<ScoreDraft[]>>
  errors: Errors
  clearError: (field: string) => void
}) {
  return (
    <>
    <FormField
      label="과거 출석 날짜"
      hint="날짜만 기록하고 출석 점수와 통계에는 넣지 않아요. 신입이면 정단원 조건 횟수에는 더해요."
    >
      <div className="flex flex-col gap-2">
        {dates.map((date, i) => (
          <div key={i} className="flex flex-col gap-1">
            <div className="flex gap-2">
              <DatePicker
                aria-label={`과거 출석 날짜 ${i + 1}`}
                value={date}
                max={todayKst()}
                className="flex-1"
                invalid={Boolean(errors[`attendanceDates.${i}`])}
                onChange={(value) => {
                  setDates((list) => list.map((d, j) => (j === i ? value : d)))
                  clearError(`attendanceDates.${i}`)
                }}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`날짜 ${i + 1} 지우기`}
                onClick={() => setDates((list) => list.filter((_, j) => j !== i))}
              >
                <X aria-hidden />
              </Button>
            </div>
            {errors[`attendanceDates.${i}`] && (
              <p role="alert" className="text-caption text-destructive">
                {errors[`attendanceDates.${i}`]}
              </p>
            )}
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={() => setDates((list) => [...list, ''])}
        >
          <Plus aria-hidden /> 날짜 추가
        </Button>
      </div>
    </FormField>

    <FormField label="앱 도입 전 연도별 점수" hint="참고용이에요. 앱의 통계와 순위에는 넣지 않아요." error={errors.yearScores}>
      <div className="flex flex-col gap-2">
        {scores.map((item, i) => (
          <div key={i} className="flex flex-col gap-1">
            <div className="flex gap-2">
              <YearPicker
                aria-label={`연도 ${i + 1}`}
                value={item.year ? Number(item.year) : null}
                invalid={Boolean(errors[`yearScores.${i}.year`])}
                className="flex-1"
                onChange={(year) => {
                  setScores((list) => list.map((s, j) => (j === i ? { ...s, year: String(year) } : s)))
                  clearError(`yearScores.${i}`)
                }}
              />
              <Input
                aria-label={`점수 ${i + 1}`}
                type="text"
                inputMode="decimal"
                value={item.score}
                placeholder="점수"
                aria-invalid={errors[`yearScores.${i}.score`] ? true : undefined}
                className="w-32"
                onChange={(event) => {
                  // 숫자와 소수점 한 개만, 소수점 아래는 한 자리까지 입력할 수 있다.
                  const next = event.target.value
                  if (!/^\d{0,3}(\.\d?)?$/.test(next)) return
                  setScores((list) => list.map((s, j) => (j === i ? { ...s, score: next } : s)))
                  clearError(`yearScores.${i}`)
                }}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`연도 ${i + 1} 지우기`}
                onClick={() => setScores((list) => list.filter((_, j) => j !== i))}
              >
                <X aria-hidden />
              </Button>
            </div>
            {(errors[`yearScores.${i}.year`] || errors[`yearScores.${i}.score`]) && (
              <p role="alert" className="text-caption text-destructive">
                {errors[`yearScores.${i}.year`] ?? errors[`yearScores.${i}.score`]}
              </p>
            )}
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={() => setScores((list) => [...list, { year: '', score: '' }])}
        >
          <Plus aria-hidden /> 연도 추가
        </Button>
      </div>
    </FormField>
    </>
  )
}
