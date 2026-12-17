import { useState, type ReactNode } from 'react'
import { CHECK_IN_OPEN_BEFORE_MIN, type EventAttendanceDto } from '@gentle-brothers/shared'
import { ChevronDownIcon, ChevronRightIcon, ChevronUpIcon } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { isStaffRole } from '@/app/navItems'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { AttendanceEditDialog } from '@/features/attendance/AttendanceEditDialog'
import { useEventAttendance, useNow } from '@/features/attendance/hooks'
import {
  BUCKETS,
  bucketOf,
  isMissed,
  matches,
  type Filter,
  type RosterMember,
} from '@/features/attendance/roster'
import { useMe } from '@/features/auth/hooks'
import { formatEventTime, toKstParts } from '@/features/events/labels'
import { bySection } from '@/features/events/roster'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'

const BADGE = {
  PRESENT: 'border-status-present text-status-present',
  LATE: 'border-status-late text-status-late',
  EARLY_LEAVE: 'border-status-early text-status-early',
  LATE_AND_EARLY_LEAVE: 'border-status-early text-status-early',
  ABSENT: 'border-muted-foreground text-muted-foreground',
}
const VOTE_LABEL = { ATTEND: '참석', ABSENT: '불참', UNDECIDED: '미정' }
const time = (iso: string | null) => (iso ? toKstParts(iso).time : null)

function Status({ member, endsAt, now }: { member: RosterMember; endsAt: string; now: number }) {
  // 요약 숫자는 미출석으로 세지만, 고칠 사람을 찾을 수 있게 따로 보여 준다.
  if (member.status === 'PENDING' || member.status === 'REJECTED') {
    return (
      <span className="border border-status-pending px-1.5 text-caption font-bold whitespace-nowrap text-status-pending">
        {member.status === 'PENDING' ? '승인 대기' : '반려'}
      </span>
    )
  }
  const bucket = bucketOf(member, endsAt, now)
  // 퇴장 전이고 아직 받는 중이면 '출석 중'
  const live = bucket === 'PRESENT' && !member.checkOutAt
  const label = live ? '출석 중' : BUCKETS.find((b) => b.key === bucket)!.label
  return <span className={cn('border px-1.5 text-caption font-bold whitespace-nowrap', BADGE[bucket])}>{label}</span>
}

function times({ checkInAt, checkOutAt }: RosterMember) {
  if (!checkInAt) return '기록 없음'
  return checkOutAt ? `${time(checkInAt)} ~ ${time(checkOutAt)}` : `${time(checkInAt)} 입장`
}

/** 고칠 수 있으면 누를 수 있는 행 */
function Row({ onClick, children }: { onClick?: () => void; children: ReactNode }) {
  const className = 'flex w-full items-center gap-3 py-2.5 text-left'
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(className, 'min-h-14')}>
      {children}
      <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </button>
  ) : (
    <div className={className}>{children}</div>
  )
}

/** 모임별 출석 현황 (ST-05). 운영진은 이름을 눌러 출석을 고친다. */
export function EventAttendancePage() {
  const { id = '' } = useParams()
  const { data: me } = useMe()
  const { data, isPending, error, refetch } = useEventAttendance(id)

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-3 px-5 pt-2 pb-10 md:max-w-5xl">
      <Link to={`/schedule/${id}`} className="flex min-h-11 items-center self-start text-label">
        ← 일정
      </Link>
      <div>
        <h1 className="text-title">출석 현황</h1>
        {data && (
          <p className="text-label font-normal text-muted-foreground">
            {data.event.title} · {formatEventTime(data.event)}
          </p>
        )}
      </div>
      {isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
      {error && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="text-label text-destructive">
            {error instanceof ApiError && error.status < 500 ? error.message : '출석 현황을 불러오지 못했어요.'}
          </p>
          <Button variant="outline" onClick={() => refetch()}>
            다시 불러오기
          </Button>
        </div>
      )}
      {data && <Roster eventId={id} data={data} staff={isStaffRole(me?.role)} myId={me?.id} />}
    </div>
  )
}

function Roster({
  eventId,
  data,
  staff: table,
  myId,
}: {
  eventId: string
  data: EventAttendanceDto
  staff: boolean
  myId?: string
}) {
  const [editing, setEditing] = useState<{ id: string; name: string; instrument: string } | null>(null)
  const now = useNow()
  const [filter, setFilter] = useState<Filter>(null)
  const [toggled, setToggled] = useState<Record<string, boolean>>({})
  const { endsAt, startsAt } = data.event
  const opensAt = Date.parse(startsAt) - CHECK_IN_OPEN_BEFORE_MIN * 60_000
  const open = now >= opensAt
  const missed = data.members.filter((m) => isMissed(m, now)).length
  const shown = open ? data.members.filter((m) => matches(m, filter, endsAt, now)) : data.members
  const sections = bySection({ parts: data.parts, members: shown })

  const pick = (next: Filter) => {
    setFilter(filter === next ? null : next)
    setToggled({})
  }

  return (
    <>
      {!open && (
        <p className="border border-border bg-muted px-4 py-3 text-label font-normal">
          입장은 {toKstParts(new Date(opensAt).toISOString()).time}부터 받아요. 지금은 대상 명단만 보여요.
        </p>
      )}
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <b className="text-body">
          {data.onlyMyPart ? '내 파트 대상' : '대상'} {data.members.length}명
        </b>
        <span className="text-caption text-muted-foreground">
          {!data.scored && '점수에 반영하지 않는 일정이에요. '}
          {open && '숫자를 누르면 그 명단만 보여요.'}
          {open && table && ' 이름을 누르면 출석을 고칠 수 있어요.'}
        </span>
      </div>
      {open && (
        <div className="grid grid-cols-5 gap-1">
          {BUCKETS.map(({ key, label, tone }) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => pick(key)}
              className={cn(
                'flex min-h-14 flex-col items-center justify-center border py-1',
                filter === key ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card',
              )}
            >
              <span className={cn('text-caption font-bold whitespace-nowrap', filter !== key && tone)}>{label}</span>
              <span className="text-heading">
                {data.members.filter((m) => bucketOf(m, endsAt, now) === key).length}
              </span>
            </button>
          ))}
        </div>
      )}
      {missed > 0 && (
        <button
          type="button"
          aria-pressed={filter === 'MISSED'}
          onClick={() => pick('MISSED')}
          className="flex min-h-13 items-center justify-between gap-2 border border-l-4 border-destructive bg-card px-4 text-left"
        >
          <b className="text-label text-destructive">참석 투표하고 미출석 {missed}명</b>
          <span className="text-caption text-muted-foreground">{filter === 'MISSED' ? '전체 보기' : '보기'}</span>
        </button>
      )}
      {shown.length === 0 && (
        <p className="border border-border bg-card px-4 py-7 text-center text-label font-normal text-muted-foreground">
          해당하는 단원이 없어요
        </p>
      )}

      {sections.map((section) => {
        const expanded = toggled[section.name] ?? (filter !== null || sections.length === 1)
        const Chevron = expanded ? ChevronUpIcon : ChevronDownIcon
        const came = section.members.filter((m) => bucketOf(m, endsAt, now) !== 'ABSENT').length
        return (
          <section key={section.name} className={cn('border border-border bg-card', table && 'md:hidden')}>
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setToggled({ ...toggled, [section.name]: !expanded })}
              className="flex min-h-13 w-full items-center gap-3 px-4 text-left"
            >
              <span className="w-24 shrink-0 text-label font-bold">{section.name}</span>
              {filter === null && open ? (
                <>
                  <span aria-hidden className="flex h-2 flex-1 bg-muted">
                    <span className="bg-highlight" style={{ width: `${(came / section.members.length) * 100}%` }} />
                  </span>
                  <span className="w-14 text-right text-caption whitespace-nowrap text-muted-foreground">
                    <b className="text-foreground">{came}</b> / {section.members.length}
                  </span>
                </>
              ) : (
                <span className="flex-1 text-right text-caption text-muted-foreground">{section.members.length}명</span>
              )}
              <Chevron aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            </button>
            {expanded && (
              <ul className="px-4">
                {section.instruments.flatMap((instrument) =>
                  instrument.members.map((member) => (
                    <li key={member.id} className="border-t border-border">
                      <Row
                        onClick={
                          table && open && member.id !== myId
                            ? () => setEditing({ id: member.id, name: member.name, instrument: instrument.name })
                            : undefined
                        }
                      >
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="text-body font-bold">
                            {member.name}{' '}
                            <span className="text-caption font-normal text-muted-foreground">{instrument.name}</span>
                          </span>
                          {open && <span className="text-caption text-muted-foreground">{times(member)}</span>}
                        </span>
                        {isMissed(member, now) && (
                          <span className="text-caption font-bold whitespace-nowrap text-destructive">참석 투표</span>
                        )}
                        {open && <Status member={member} endsAt={endsAt} now={now} />}
                      </Row>
                    </li>
                  )),
                )}
              </ul>
            )}
          </section>
        )
      })}

      {table && shown.length > 0 && (
        <div className="hidden border border-border bg-card px-3 pb-2 md:block">
          <Table>
            <TableHeader>
              <TableRow>
                {['파트', '악기', '이름', '투표', '상태', '입장', '퇴장', ''].map((head) => (
                  <TableHead key={head}>{head}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {sections.flatMap((section) =>
                section.instruments.flatMap((instrument) =>
                  instrument.members.map((member) => (
                    <TableRow key={member.id}>
                      <TableCell>{section.name}</TableCell>
                      <TableCell>{instrument.name}</TableCell>
                      <TableCell className="font-bold">{member.name}</TableCell>
                      <TableCell className={cn(isMissed(member, now) && 'font-bold text-destructive')}>
                        {member.response ? VOTE_LABEL[member.response] : '미투표'}
                      </TableCell>
                      <TableCell>{open ? <Status member={member} endsAt={endsAt} now={now} /> : '-'}</TableCell>
                      <TableCell>{time(member.checkInAt) ?? '-'}</TableCell>
                      <TableCell>{time(member.checkOutAt) ?? '-'}</TableCell>
                      <TableCell>
                        {open && member.id !== myId && (
                          <Button
                            variant="outline"
                            onClick={() => setEditing({ id: member.id, name: member.name, instrument: instrument.name })}
                          >
                            수정하기
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  )),
                ),
              )}
            </TableBody>
          </Table>
        </div>
      )}
      {editing && <AttendanceEditDialog eventId={eventId} member={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
