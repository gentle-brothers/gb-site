import { useEffect, useRef, useState } from 'react'
import { MIN_RECORD_YEAR } from '@gentle-brothers/shared'
import koLocale from '@fullcalendar/core/locales/ko'
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'
import multiMonthPlugin from '@fullcalendar/multimonth'
import FullCalendar from '@fullcalendar/react'
import { MonthGrid, PickerHeader, YearGrid } from './YearGrid'
import './picker-calendar.css'

const pad = (n: number) => String(n).padStart(2, '0')
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
/** 'YYYY-MM-DD'를 로컬 날짜로 읽는다(UTC로 읽으면 하루가 밀릴 수 있다). */
export const parseDay = (value: string) => {
  const [y, m, d] = value.split('-').map(Number)
  return y && m && d ? new Date(y, m - 1, d) : undefined
}
export const dayKey = key

const BUTTON_TEXT = { prev: '‹', next: '›', prevYear: '«', nextYear: '»' }
const BUTTON_HINTS = {
  prev: '이전',
  next: '다음',
  prevYear: '1년 전',
  nextYear: '1년 뒤',
}

type Step = 'day' | 'month' | 'year'
const isTitle = (target: EventTarget | null) =>
  Boolean((target as HTMLElement | null)?.closest('.fc-toolbar-title'))

/**
 * 날짜 선택 달력(년월일). `max`(YYYY-MM-DD) 이후는 보이지만 고를 수 없다.
 * 제목을 누르면 월 목록, 한 번 더 누르면 연도 목록으로 올라간다.
 */
export function DateCalendar({
  value,
  max,
  onPick,
}: {
  value: string
  max: string
  onPick: (value: string) => void
}) {
  const maxDate = parseDay(max)!
  const calendar = useRef<FullCalendar>(null)
  const [step, setStep] = useState<Step>('day')
  // 값이 없으면 이번 달에서 연다. 미래까지 고를 수 있는 달력이 마지막 달에서 열리지 않게 한다.
  const [today] = useState(() => new Date())
  const start = parseDay(value) ?? (today < maxDate ? today : maxDate)
  const [cursor, setCursor] = useState({ year: start.getFullYear(), month: start.getMonth() + 1 })
  const maxYear = maxDate.getFullYear()
  const maxMonth = maxDate.getMonth() + 1

  useEffect(() => {
    if (step === 'day') calendar.current?.getApi().updateSize()
  }, [step])

  const goTo = (year: number, month: number) => {
    calendar.current?.getApi().gotoDate(new Date(year, month - 1, 1))
    setCursor({ year, month })
    setStep('day')
  }

  return (
    <div
      className="picker-calendar picker-calendar-date w-full"
      onClick={(event) => step === 'day' && isTitle(event.target) && setStep('month')}
    >
      <div className={step === 'day' ? '' : 'hidden'}>
        <FullCalendar
          ref={calendar}
          plugins={[dayGridPlugin, interactionPlugin]}
          initialView="dayGridMonth"
          initialDate={start}
          locale={koLocale}
          height="auto"
          fixedWeekCount={false}
          stickyHeaderDates={false}
          headerToolbar={{ left: 'prevYear,prev', center: 'title', right: 'next,nextYear' }}
          buttonText={BUTTON_TEXT}
          buttonHints={BUTTON_HINTS}
          titleFormat={{ year: 'numeric', month: 'long' }}
          dayCellContent={(arg) => String(arg.date.getDate())}
          validRange={{
            start: new Date(MIN_RECORD_YEAR, 0, 1),
            end: new Date(maxYear, maxMonth, 1),
          }}
          datesSet={(arg) => {
            const d = arg.view.currentStart
            setCursor({ year: d.getFullYear(), month: d.getMonth() + 1 })
          }}
          dayCellClassNames={(arg) => [
            ...(key(arg.date) === value ? ['is-selected'] : []),
            ...(arg.date > maxDate ? ['fc-day-disabled'] : []),
          ]}
          dateClick={(info) => {
            if (info.date <= maxDate) onPick(info.dateStr)
          }}
        />
      </div>

      {step === 'month' && (
        <>
          <PickerHeader
            title={`${cursor.year}년`}
            onTitle={() => setStep('year')}
            prevDisabled={cursor.year <= MIN_RECORD_YEAR}
            nextDisabled={cursor.year >= maxYear}
            onPrev={() => setCursor({ ...cursor, year: cursor.year - 1 })}
            onNext={() => setCursor({ ...cursor, year: cursor.year + 1 })}
          />
          <MonthGrid
            value={cursor.month}
            isDisabled={(month) => cursor.year === maxYear && month > maxMonth}
            onPick={(month) => goTo(cursor.year, month)}
          />
        </>
      )}
      {step === 'year' && (
        <YearGrid
          value={cursor.year}
          min={MIN_RECORD_YEAR}
          max={maxYear}
          onPick={(year) => {
            setCursor({ year, month: year === maxYear ? Math.min(cursor.month, maxMonth) : cursor.month })
            setStep('month')
          }}
        />
      )}
    </div>
  )
}

export interface YearMonth {
  year: number
  month: number
}

/**
 * 년월 선택 달력(연도와 월만). 한 해의 12개월 칸 중 하나를 고르고, `max` 이후의 달은 보이지만 고를 수 없다.
 * 제목(연도)을 누르면 연도 목록이 열린다.
 */
export function MonthCalendar({
  value,
  max,
  onPick,
}: {
  value: YearMonth | null
  max: YearMonth
  onPick: (value: YearMonth) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const calendar = useRef<FullCalendar>(null)
  const [step, setStep] = useState<'month' | 'year'>('month')
  const [year, setYear] = useState(value?.year ?? max.year)

  // 칸마다 선택됨/선택 불가 표시를 붙인다. FullCalendar가 그린 12개 칸을 순서대로 1~12월로 본다.
  useEffect(() => {
    const mark = () => {
      root.current?.querySelectorAll<HTMLElement>('.fc-multimonth-month').forEach((el, index) => {
        const month = index + 1
        const future = year * 12 + month > max.year * 12 + max.month
        const selected = value?.year === year && value.month === month
        el.toggleAttribute('data-disabled', future)
        el.toggleAttribute('data-selected', selected)
        el.dataset.month = String(month)
        el.setAttribute('role', 'button')
        el.setAttribute('aria-disabled', String(future))
        el.setAttribute('aria-label', `${year}년 ${month}월`)
        el.setAttribute('tabindex', future ? '-1' : '0')
      })
    }
    mark()
    const timer = setTimeout(mark, 0)
    return () => clearTimeout(timer)
  }, [value, max.year, max.month, year, step])

  useEffect(() => {
    if (step === 'month') calendar.current?.getApi().updateSize()
  }, [step])

  const pick = (target: EventTarget | null) => {
    const el = (target as HTMLElement | null)?.closest<HTMLElement>('.fc-multimonth-month')
    if (!el || el.hasAttribute('data-disabled')) return
    onPick({ year, month: Number(el.dataset.month) })
  }

  return (
    <div
      ref={root}
      className="picker-calendar picker-calendar-month w-full"
      onClick={(event) => {
        if (step !== 'month') return
        if (isTitle(event.target)) setStep('year')
        else pick(event.target)
      }}
      onKeyDown={(event) => {
        if (step === 'month' && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          pick(event.target)
        }
      }}
    >
      <div className={step === 'month' ? '' : 'hidden'}>
        <FullCalendar
          ref={calendar}
          plugins={[multiMonthPlugin, interactionPlugin]}
          initialView="multiMonthYear"
          initialDate={new Date(value?.year ?? max.year, 0, 1)}
          locale={koLocale}
          height="auto"
          multiMonthMaxColumns={3}
          multiMonthMinWidth={90}
          headerToolbar={{ left: 'prev', center: 'title', right: 'next' }}
          buttonText={BUTTON_TEXT}
          buttonHints={BUTTON_HINTS}
          titleFormat={{ year: 'numeric' }}
          multiMonthTitleFormat={{ month: 'long' }}
          validRange={{ start: new Date(MIN_RECORD_YEAR, 0, 1), end: new Date(max.year + 1, 0, 1) }}
          datesSet={(arg) => setYear(arg.start.getFullYear())}
        />
      </div>
      {step === 'year' && (
        <YearGrid
          value={year}
          min={MIN_RECORD_YEAR}
          max={max.year}
          onPick={(next) => {
            calendar.current?.getApi().gotoDate(new Date(next, 0, 1))
            setYear(next)
            setStep('month')
          }}
        />
      )}
    </div>
  )
}
