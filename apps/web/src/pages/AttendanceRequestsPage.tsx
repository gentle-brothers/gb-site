import { useState } from 'react'
import { ATTENDANCE_REQUEST_REASON_LABEL, type AttendanceRequestItem } from '@gentle-brothers/shared'
import { Link } from 'react-router'
import { isStaffRole } from '@/app/navItems'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'
import { useAttendanceRequests, useDecideRequest } from '@/features/attendance/hooks'
import { useMe } from '@/features/auth/hooks'
import { ATTENDANCE_LABEL, formatDay, toKstParts } from '@/features/events/labels'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'

const STATUS_TONE: Partial<Record<AttendanceRequestItem['status'], string>> = {
  PRESENT: 'border-status-present text-status-present',
  LATE: 'border-destructive text-destructive',
  LATE_AND_EARLY_LEAVE: 'border-destructive text-destructive',
  EARLY_LEAVE: 'border-destructive text-destructive',
  REJECTED: 'border-destructive text-destructive',
}

function Status({ status }: { status: AttendanceRequestItem['status'] }) {
  return (
    <span className={cn('border px-1.5 text-caption font-bold', STATUS_TONE[status])}>
      {status === 'REJECTED' ? '반려' : ATTENDANCE_LABEL[status]}
    </span>
  )
}

const when = (iso: string) => {
  const at = toKstParts(iso)
  return `${formatDay(at.date)} ${at.time}`
}

/** 일정별, 운영진이면 그 안에서 파트별로 묶는다. */
function groupBy<T>(items: T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>()
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item])
  return [...groups.values()]
}

/** 임시 출석 승인 (PL-01) */
export function AttendanceRequestsPage() {
  const { data: me } = useMe()
  const { data, error, isPending, refetch } = useAttendanceRequests()
  const decide = useDecideRequest()
  const [rejecting, setRejecting] = useState<AttendanceRequestItem | null>(null)
  const [showDecided, setShowDecided] = useState(false)
  const staff = isStaffRole(me?.role)

  const send = (id: string, decision: 'approve' | 'reject') =>
    decide.mutate(
      { id, decision },
      {
        onSuccess: () => toast.add({ title: decision === 'approve' ? '승인했어요' : '반려했어요' }),
        onError: (failed) => {
          const why = failed instanceof ApiError && failed.status < 500 ? failed.message : null
          toast.add({ title: why ?? '처리하지 못했어요. 다시 눌러 주세요.', priority: 'high' })
        },
      },
    )

  const card = (item: AttendanceRequestItem) => (
    <li key={item.id} className="flex flex-col gap-2 border border-border bg-card p-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-body font-bold">
          {item.member.name} <span className="text-caption font-normal text-muted-foreground">{item.member.partName}</span>
        </p>
        <span className="text-caption text-muted-foreground">{toKstParts(item.requestedAt).time} 신청</span>
      </div>
      <p className="text-label font-normal">{ATTENDANCE_REQUEST_REASON_LABEL[item.reason]}</p>
      {item.memo && <p className="text-caption text-muted-foreground">“{item.memo}”</p>}
      <p className="text-caption text-muted-foreground">
        승인하면 <Status status={item.status} />
      </p>
      {item.canDecide ? (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-12" disabled={decide.isPending} onClick={() => setRejecting(item)}>
            반려하기
          </Button>
          <Button className="h-12" disabled={decide.isPending} onClick={() => send(item.id, 'approve')}>
            승인하기
          </Button>
        </div>
      ) : (
        <p className="text-caption text-muted-foreground">내 신청은 운영진이나 다른 사람이 처리해요.</p>
      )}
    </li>
  )

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-3 px-5 pt-4 pb-10">
      <Button variant="ghost" className="self-start" nativeButton={false} render={<Link to={staff ? '/staff' : '/'} />}>
        {staff ? '← 관리로' : '← 홈으로'}
      </Button>
      <header>
        <h1 className="text-title">임시 출석 승인</h1>
        {data && (
          <p className="text-caption text-muted-foreground">
            {data.allParts ? '전체 파트' : `${data.partName} 파트`} · 대기 {data.pending.length}건
          </p>
        )}
      </header>

      {isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
      {error && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="text-label text-destructive">
            {error instanceof ApiError && error.status === 403 ? '파트장과 운영진만 볼 수 있어요.' : '불러오지 못했어요.'}
          </p>
          <Button variant="outline" onClick={() => refetch()}>
            다시 불러오기
          </Button>
        </div>
      )}

      {data && data.pending.length === 0 && (
        <p className="border border-border bg-card px-4 py-7 text-center text-label font-normal text-muted-foreground">
          승인할 신청이 없어요
        </p>
      )}
      {data &&
        groupBy(data.pending, (r) => r.event.id).map((items) => (
          <section key={items[0]!.event.id} className="flex flex-col gap-2">
            <h2 className="text-label font-bold">
              {items[0]!.event.title} · {when(items[0]!.event.startsAt)}
            </h2>
            {data.allParts ? (
              groupBy(items, (r) => r.member.partId ?? '').map((part) => (
                <div key={part[0]!.member.partId} className="flex flex-col gap-2">
                  <h3 className="text-caption font-bold">
                    {part[0]!.member.partName} ·{' '}
                    {part[0]!.member.leaderName ? `파트장 ${part[0]!.member.leaderName}` : '파트장 없음'}
                  </h3>
                  <ul className="flex flex-col gap-2">{part.map(card)}</ul>
                </div>
              ))
            ) : (
              <ul className="flex flex-col gap-2">{items.map(card)}</ul>
            )}
          </section>
        ))}

      {data && data.decided.length > 0 && (
        <section className="border-t border-border">
          <button
            type="button"
            aria-expanded={showDecided}
            onClick={() => setShowDecided((open) => !open)}
            className="flex min-h-12 w-full items-center justify-between text-label font-bold"
          >
            처리한 신청 {data.decided.length}건
            <span className="text-muted-foreground">{showDecided ? '접기' : '펼치기'}</span>
          </button>
          {showDecided && (
            <ul>
              {data.decided.map((item) => (
                <li key={item.id} className="flex flex-col gap-1 border-t border-border py-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <b className="text-label">
                      {item.member.name} · {item.event.title}
                    </b>
                    <Status status={item.status} />
                  </div>
                  <p className="text-caption text-muted-foreground">
                    {item.decidedByName} 님이 {item.decision === 'APPROVED' ? '승인' : '반려'} ·{' '}
                    {item.decidedAt && when(item.decidedAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {rejecting && (
        <Dialog open onOpenChange={(open) => !open && setRejecting(null)}>
          <DialogContent className="max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:max-w-full max-md:translate-x-0 max-md:translate-y-0">
            <DialogTitle>{rejecting.member.name} 님의 신청을 반려할까요?</DialogTitle>
            <DialogDescription>출석으로 인정하지 않아요. 되돌리려면 운영진에게 요청해야 해요.</DialogDescription>
            <Button
              className="h-12"
              onClick={() => {
                send(rejecting.id, 'reject')
                setRejecting(null)
              }}
            >
              반려하기
            </Button>
            <DialogClose render={<Button variant="outline" />}>닫기</DialogClose>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
