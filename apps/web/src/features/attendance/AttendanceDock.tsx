import { useState } from 'react'
import { recordsAttendance, type EventDetailDto } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'
import { toKstParts } from '@/features/events/labels'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'
import type { CheckKind } from './api'
import { useCheck, useLocation, useNow } from './hooks'
import { dockState, needsLocation, type Tone } from './state'

const toneClass: Record<Tone, string> = {
  muted: 'text-muted-foreground',
  good: 'text-status-present',
  bad: 'text-destructive',
}

const BUTTON = 'h-14 w-full text-heading md:h-14'
/** 화면 아래에서 올라오는 확인 창 */
const SHEET = 'top-auto bottom-0 max-w-full translate-y-0 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:max-w-md'

/** 입장/퇴장 버튼과 그 위의 상태 한 줄 (ATT-01). */
export function AttendanceDock(props: { event: EventDetailDto; className?: string }) {
  // 입장을 받지 않는 일정은 버튼도 위치 확인도 없다.
  return recordsAttendance(props.event) ? <Dock {...props} /> : null
}

function Dock({ event, className }: { event: EventDetailDto; className?: string }) {
  const now = useNow()
  const { state: location, refresh } = useLocation(needsLocation(event, now))
  const check = useCheck()
  const [dialog, setDialog] = useState<'early' | 'temp' | null>(null)
  const state = dockState(event, location, now)

  const send = (kind: CheckKind) => {
    if (location.kind !== 'ok') return
    check.mutate(
      { eventId: event.id, kind, ...location.position },
      {
        onSuccess: (result) => {
          const time = toKstParts(kind === 'check-in' ? result.checkInAt : result.checkOutAt!).time
          toast.add({ title: `${kind === 'check-in' ? '입장했어요' : '퇴장했어요'} ${time}` })
        },
        onError: (error) => {
          const reason = error instanceof ApiError && error.status < 500 ? error.message : null
          toast.add({ title: reason ?? '저장하지 못했어요. 다시 눌러 주세요.', priority: 'high' })
          refresh()
        },
      },
    )
  }

  const press = () => {
    if (state.action === 'temp') return setDialog('temp')
    if (state.action === 'check-out' && state.earlyUntil) return setDialog('early')
    if (state.action) send(state.action)
  }

  return (
    <div className={cn('flex flex-col gap-2 border-t border-border bg-background px-5 pt-2.5 pb-3', className)}>
      <p role="status" className="text-center text-caption text-muted-foreground">
        {state.label && <b className={toneClass[state.tone]}>{state.label} · </b>}
        <span className={cn(!state.label && toneClass[state.tone])}>{state.note}</span>
        {state.retry && (
          <button type="button" onClick={refresh} className="-my-3 ml-1 min-h-11 px-1 font-bold text-highlight-text">
            다시 확인하기
          </button>
        )}
      </p>
      <Button className={BUTTON} disabled={!state.action || check.isPending} onClick={press}>
        {state.button}
      </Button>

      <Dialog open={dialog === 'early'} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className={SHEET}>
          <DialogTitle>지금 퇴장하면 조퇴예요</DialogTitle>
          <DialogDescription>{state.earlyUntil}부터 퇴장하면 출석이에요. 한 번 퇴장하면 되돌릴 수 없어요.</DialogDescription>
          <Button
            className={BUTTON}
            onClick={() => {
              setDialog(null)
              send('check-out')
            }}
          >
            조퇴하고 퇴장하기
          </Button>
          <DialogClose render={<Button variant="outline" />}>닫기</DialogClose>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === 'temp'} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className={SHEET}>
          <DialogTitle>임시 출석은 준비 중이에요</DialogTitle>
          <DialogDescription>지금은 앱에서 신청할 수 없어요. 운영진에게 말씀해 주세요.</DialogDescription>
          <div className="text-label font-normal">
            <p className="font-bold">위치 권한 켜는 법</p>
            <p>아이폰: 설정 → 개인정보 보호 및 보안 → 위치 서비스</p>
            <p>안드로이드: 주소창 왼쪽 버튼 → 권한 → 위치</p>
          </div>
          <Button
            className={BUTTON}
            onClick={() => {
              setDialog(null)
              refresh()
            }}
          >
            위치 다시 확인하기
          </Button>
          <DialogClose render={<Button variant="outline" />}>닫기</DialogClose>
        </DialogContent>
      </Dialog>
    </div>
  )
}
