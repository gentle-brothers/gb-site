import { useState } from 'react'
import {
  ATTENDANCE_REQUEST_MEMO_MAX_LENGTH,
  ATTENDANCE_REQUEST_REASON_LABEL,
  type AttendanceRequestInput,
} from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toast'
import { ApiError } from '@/lib/api'
import { useAttendanceRequest } from './hooks'

type Reason = AttendanceRequestInput['reason']

/** 임시 출석 사유 입력 (ATT-02) */
export function TempRequestDialog({
  eventId,
  initialReason,
  className,
  onClose,
}: {
  eventId: string
  initialReason: Reason
  className: string
  onClose: () => void
}) {
  const [reason, setReason] = useState<Reason>(initialReason)
  const [memo, setMemo] = useState('')
  const send = useAttendanceRequest()

  const submit = () =>
    send.mutate(
      { eventId, reason, memo },
      {
        onSuccess: () => {
          toast.add({ title: '임시 출석을 신청했어요' })
          onClose()
        },
        onError: (error) => {
          const why = error instanceof ApiError && error.status < 500 ? error.message : null
          toast.add({ title: why ?? '신청하지 못했어요. 다시 눌러 주세요.', priority: 'high' })
        },
      },
    )

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={className}>
        <DialogTitle>임시 출석 신청</DialogTitle>
        <DialogDescription>파트장이 승인하면 신청한 시각으로 출석이 정해져요.</DialogDescription>
        <RadioGroup aria-label="사유" value={reason} onValueChange={(value) => setReason(value as Reason)}>
          {(Object.keys(ATTENDANCE_REQUEST_REASON_LABEL) as Reason[]).map((key) => (
            <label key={key} className="flex min-h-12 items-center gap-3 border border-border px-3.5 text-body has-data-checked:border-primary has-data-checked:font-bold">
              <RadioGroupItem value={key} />
              {ATTENDANCE_REQUEST_REASON_LABEL[key]}
            </label>
          ))}
        </RadioGroup>
        <Field>
          <FieldLabel htmlFor="request-memo">
            메모<span className="font-normal text-muted-foreground">(선택)</span>
          </FieldLabel>
          <Textarea
            id="request-memo"
            value={memo}
            maxLength={ATTENDANCE_REQUEST_MEMO_MAX_LENGTH}
            placeholder="예: 실내라 위치가 다르게 잡혀요"
            onChange={(e) => setMemo(e.target.value)}
          />
        </Field>
        <Button className="h-14 text-heading" disabled={send.isPending} onClick={submit}>
          신청하기
        </Button>
        <DialogClose render={<Button variant="outline" />}>닫기</DialogClose>
      </DialogContent>
    </Dialog>
  )
}
