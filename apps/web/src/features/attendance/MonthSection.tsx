import type { AttendanceStatus, MyAttendanceDto, MyAttendanceItem } from '@gentle-brothers/shared'
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { Link } from 'react-router'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ATTENDANCE_LABEL, formatDay, toKstParts } from '@/features/events/labels'
import { cn } from '@/lib/utils'

const TONE: Record<AttendanceStatus, string> = {
  PRESENT: 'border-status-present text-status-present',
  LATE: 'border-status-late text-status-late',
  EARLY_LEAVE: 'border-status-early text-status-early',
  LATE_AND_EARLY_LEAVE: 'border-status-early text-status-early',
  PENDING: 'border-status-pending text-status-pending',
  ABSENT: 'border-muted-foreground text-muted-foreground',
  REJECTED: 'border-muted-foreground text-muted-foreground',
}

/** 상태 배지. 색과 글자를 함께 쓴다. 진행 중인 모임은 조퇴 대신 '출석 중'이다. */
function StatusBadge({ item }: { item: MyAttendanceItem }) {
  const live = item.inProgress && item.status === 'EARLY_LEAVE'
  const status = live ? 'PRESENT' : item.inProgress && item.status === 'LATE_AND_EARLY_LEAVE' ? 'LATE' : item.status
  return (
    <span className={cn('border px-1.5 text-caption font-bold whitespace-nowrap', TONE[status])}>
      {live ? '출석 중' : ATTENDANCE_LABEL[status]}
    </span>
  )
}

const time = (iso: string | null) => (iso ? toKstParts(iso).time : null)
const score = (item: MyAttendanceItem) => {
  if (!item.counted) return '점수 미반영'
  return item.score === null ? '-' : `${item.score.toFixed(1)}점`
}

function times(item: MyAttendanceItem) {
  if (!item.checkInAt) return '기록 없음'
  if (item.checkOutAt) return `${time(item.checkInAt)} ~ ${time(item.checkOutAt)}`
  return `${time(item.checkInAt)} 입장${item.inProgress ? '' : ' · 퇴장 기록 없음'}`
}

/** 한 달. 제목에 참여 / 대상 모임 수와 막대를 보여 주고, 펼치면 모임별 기록이 나온다. */
export function MonthSection({
  data,
  open,
  onToggle,
  table,
}: {
  data: MyAttendanceDto['months'][number]
  open: boolean
  onToggle: () => void
  /** 운영진의 넓은 화면에서는 표로 보여 준다 */
  table: boolean
}) {
  const Chevron = open ? ChevronUpIcon : ChevronDownIcon
  return (
    <section className="border border-border bg-card">
      <h2>
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex h-14 w-full items-center gap-3 px-4 text-left">
          <span className="w-9 text-body font-bold">{data.month}월</span>
          <span aria-hidden className="flex h-2 flex-1 bg-muted">
            <span className="bg-highlight" style={{ width: `${data.total ? (data.attended / data.total) * 100 : 0}%` }} />
          </span>
          <span className="text-caption whitespace-nowrap text-muted-foreground">
            <b className="text-foreground">{data.attended}</b> / {data.total} · {data.score.toFixed(1)}점
          </span>
          <Chevron aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </h2>
      {open && (
        <ul className={cn('px-4', table && 'md:hidden')}>
          {data.items.map((item) => {
            const at = toKstParts(item.startsAt)
            return (
              <li key={item.eventId} className="border-t border-border">
                <Link to={`/schedule/${item.eventId}`} className="flex items-center gap-3 py-3">
                  <span className="flex w-11 shrink-0 flex-col items-center">
                    <span className="text-heading">{Number(at.date.slice(8))}</span>
                    <span className="text-caption text-muted-foreground">
                      {formatDay(at.date).replace(/^.*\((.)\)$/, '$1')}
                    </span>
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-body font-bold">{item.title}</span>
                    <span className="text-caption text-muted-foreground">{times(item)}</span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <StatusBadge item={item} />
                    <span className="text-caption font-bold">{score(item)}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {open && table && (
        <div className="hidden border-t border-border px-3 pb-2 md:block">
          <Table>
            <TableHeader>
              <TableRow>
                {['날짜', '일정', '입장', '퇴장', '상태', '점수'].map((head) => (
                  <TableHead key={head}>{head}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((item) => (
                <TableRow key={item.eventId}>
                  <TableCell>{formatDay(toKstParts(item.startsAt).date)}</TableCell>
                  <TableCell>
                    <Link to={`/schedule/${item.eventId}`} className="font-bold">
                      {item.title}
                    </Link>
                  </TableCell>
                  <TableCell>{time(item.checkInAt) ?? '-'}</TableCell>
                  <TableCell>{time(item.checkOutAt) ?? '-'}</TableCell>
                  <TableCell>
                    <StatusBadge item={item} />
                  </TableCell>
                  <TableCell>{score(item)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  )
}
