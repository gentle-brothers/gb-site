import { useState, type FormEvent } from 'react'
import {
  ATTENDANCE_OVERRIDE_REASON_MAX_LENGTH,
  ATTENDANCE_REQUEST_REASON_LABEL,
  attendanceOverrideSchema,
  attendanceStatusOf,
  type AttendanceOverrideInput,
  type AttendanceRecordDto,
} from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toast'
import { ATTENDANCE_LABEL, formatDay, toKstParts } from '@/features/events/labels'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useAttendanceRecord, useDecideRequest, useSaveAttendance } from './hooks'
import { toInstant } from './instant'

type Status = AttendanceOverrideInput['status']
const STATUSES: Status[] = ['PRESENT', 'LATE', 'EARLY_LEAVE', 'LATE_AND_EARLY_LEAVE', 'ABSENT']

const time = (iso: string | null) => (iso ? toKstParts(iso).time : '')
const range = (from: string | null, to: string | null) => (from ? `${time(from)} ~ ${time(to) || '기록 없음'}` : '기록 없음')

const failure = (error: unknown) =>
  error instanceof ApiError && error.status < 500 ? error.message : '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.'

/** 운영진의 출석 수정 창 (ST-05) */
export function AttendanceEditDialog({
  eventId,
  member,
  onClose,
}: {
  eventId: string
  member: { id: string; name: string; instrument: string }
  onClose: () => void
}) {
  const { data, error } = useAttendanceRecord(eventId, member.id)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className="max-h-[90dvh] content-start overflow-y-auto max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:max-w-full max-md:translate-x-0 max-md:translate-y-0">
        <DialogTitle>
          {member.name} · {member.instrument}
        </DialogTitle>
        {error && <p role="alert" className="text-label text-destructive">출석 기록을 불러오지 못했어요.</p>}
        {!data && !error && <DialogDescription>불러오는 중이에요</DialogDescription>}
        {data?.request && <Pending request={data.request} onDone={onClose} />}
        {data && !data.request && <Form data={data} eventId={eventId} memberId={member.id} onDone={onClose} />}
        <DialogClose render={<Button variant="outline" />}>닫기</DialogClose>
        {data && <History logs={data.logs} />}
      </DialogContent>
    </Dialog>
  )
}

function Pending({ request, onDone }: { request: NonNullable<AttendanceRecordDto['request']>; onDone: () => void }) {
  const decide = useDecideRequest()
  const send = (decision: 'approve' | 'reject') =>
    decide.mutate(
      { id: request.id, decision },
      {
        onSuccess: () => {
          toast.add({ title: decision === 'approve' ? '승인했어요' : '반려했어요' })
          onDone()
        },
        onError: (error) => toast.add({ title: failure(error), priority: 'high' }),
      },
    )

  return (
    <>
      <DialogDescription>
        {time(request.requestedAt)} 임시 출석 신청 · {ATTENDANCE_REQUEST_REASON_LABEL[request.reason]}
      </DialogDescription>
      {request.memo && <p className="text-caption text-muted-foreground">“{request.memo}”</p>}
      <p className="text-label font-normal">
        승인하면 <b>{ATTENDANCE_LABEL[request.status]}</b>
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" className="h-12" disabled={decide.isPending} onClick={() => send('reject')}>
          반려하기
        </Button>
        <Button className="h-12" disabled={decide.isPending} onClick={() => send('approve')}>
          승인하기
        </Button>
      </div>
    </>
  )
}

function Form({
  data,
  eventId,
  memberId,
  onDone,
}: {
  data: AttendanceRecordDto
  eventId: string
  memberId: string
  onDone: () => void
}) {
  const { record, window, rules } = data
  const save = useSaveAttendance()
  const [status, setStatus] = useState<Status>(() => {
    if (!record) return 'PRESENT'
    return record.status === 'PENDING' || record.status === 'REJECTED' ? 'ABSENT' : record.status
  })
  // 기록이 없으면 정상 출석 시각을 채워 둔다.
  const [checkIn, setCheckIn] = useState(time(record ? record.checkInAt : window.startsAt))
  const [checkOut, setCheckOut] = useState(time(record ? record.checkOutAt : window.endsAt))
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const absent = status === 'ABSENT'

  const instants = (inTime: string, outTime: string) => ({
    checkInAt: toInstant(inTime, window, record?.checkInAt ?? null),
    checkOutAt: toInstant(outTime, window, record?.checkOutAt ?? null),
  })

  /** 시각을 바꾸면 규칙에 맞는 상태를 골라 준다. 상태는 그 뒤에 직접 바꿀 수 있다. */
  const changeTimes = (inTime: string, outTime: string) => {
    setCheckIn(inTime)
    setCheckOut(outTime)
    setMessage(null)
    const next = instants(inTime, outTime)
    if (next.checkInAt) setStatus(attendanceStatusOf(window, rules, next.checkInAt, next.checkOutAt))
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const times = absent ? { checkInAt: null, checkOutAt: null } : instants(checkIn, checkOut)
    const parsed = attendanceOverrideSchema.safeParse({ status, ...times, reason })
    if (!parsed.success) return setMessage(parsed.error.issues[0]!.message)
    save.mutate(
      { eventId, memberId, ...parsed.data },
      {
        onSuccess: () => {
          toast.add({ title: '수정 완료했어요' })
          onDone()
        },
        onError: (error) => setMessage(failure(error)),
      },
    )
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3">
      <DialogDescription>
        {record
          ? `지금 ${ATTENDANCE_LABEL[record.status]} · ${range(record.checkInAt, record.checkOutAt)}`
          : '출석 기록이 없어요'}
      </DialogDescription>
      <div role="radiogroup" aria-label="상태" className="grid grid-cols-3 gap-1.5">
        {STATUSES.map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={status === value}
            onClick={() => setStatus(value)}
            className={cn(
              'min-h-11 border text-label',
              status === value ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card',
            )}
          >
            {value === 'LATE_AND_EARLY_LEAVE' ? '지각·조퇴' : ATTENDANCE_LABEL[value]}
          </button>
        ))}
      </div>
      {!absent && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Field>
              <FieldLabel htmlFor="edit-in">입장</FieldLabel>
              <Input id="edit-in" type="time" className="h-11" value={checkIn} onChange={(e) => changeTimes(e.target.value, checkOut)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="edit-out">퇴장</FieldLabel>
              <Input id="edit-out" type="time" className="h-11" value={checkOut} onChange={(e) => changeTimes(checkIn, e.target.value)} />
            </Field>
          </div>
          {!checkOut && (
            <button
              type="button"
              onClick={() => changeTimes(checkIn, time(window.endsAt))}
              className="min-h-11 self-start text-label font-bold text-highlight-text"
            >
              퇴장을 종료 시각({time(window.endsAt)})으로 채우기
            </button>
          )}
        </>
      )}
      <Field data-invalid={message ? true : undefined}>
        <FieldLabel htmlFor="edit-reason">사유 (필수)</FieldLabel>
        <Input
          id="edit-reason"
          className="h-11"
          value={reason}
          maxLength={ATTENDANCE_OVERRIDE_REASON_MAX_LENGTH}
          placeholder="예: 퇴장 버튼을 못 눌렀어요"
          onChange={(e) => {
            setReason(e.target.value)
            setMessage(null)
          }}
        />
        {message && <FieldError>{message}</FieldError>}
      </Field>
      <Button type="submit" className="h-12" disabled={save.isPending}>
        저장하기
      </Button>
    </form>
  )
}

function History({ logs }: { logs: AttendanceRecordDto['logs'] }) {
  return (
    <section className="flex flex-col gap-2 border-t border-border pt-2">
      <h3 className="text-caption font-bold">수정 이력</h3>
      {logs.length === 0 && <p className="text-caption text-muted-foreground">아직 수정한 적이 없어요</p>}
      {logs.map((log) => {
        const at = toKstParts(log.createdAt)
        return (
          <p key={log.createdAt} className="text-caption text-muted-foreground">
            <b className="text-foreground">
              {log.fromStatus ? ATTENDANCE_LABEL[log.fromStatus] : '기록 없음'} → {ATTENDANCE_LABEL[log.toStatus]}
            </b>{' '}
            · {range(log.fromCheckInAt, log.fromCheckOutAt)} → {range(log.toCheckInAt, log.toCheckOutAt)}
            <br />
            {log.changedByName} · {formatDay(at.date)} {at.time}
            {log.reason && ` · “${log.reason}”`}
          </p>
        )
      })}
    </section>
  )
}
