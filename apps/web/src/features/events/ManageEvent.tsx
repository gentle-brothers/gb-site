import { useState } from 'react'
import type { EventDto } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { FormCard } from '@/features/registration/FormCard'
import { ApiError } from '@/lib/api'
import { useDeleteEvent } from './hooks'

/** 수정 화면의 복제와 삭제. 출석 기록이 있는 일정은 서버가 거절한다. */
export function ManageEvent({
  event,
  onDuplicate,
  onDeleted,
}: {
  event: EventDto
  onDuplicate: () => void
  onDeleted: () => void
}) {
  const remove = useDeleteEvent()
  const [confirming, setConfirming] = useState(false)

  return (
    <FormCard title="일정 관리">
      <Button type="button" variant="outline" className="w-full" onClick={onDuplicate}>
        복제해서 만들기
      </Button>
      <p className="text-caption text-muted-foreground">
        내용을 그대로 가져와 새 일정을 만들어요. 날짜만 바꾸면 돼요.
      </p>
      {confirming ? (
        <div role="alertdialog" aria-label="일정 삭제 확인" className="flex flex-col gap-3 border border-destructive p-3">
          <p className="text-label">"{event.title}" 일정을 삭제할까요? 되돌릴 수 없어요.</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={() => setConfirming(false)}>
              닫기
            </Button>
            <Button
              type="button"
              variant="outline"
              className="flex-1 border-destructive text-destructive"
              disabled={remove.isPending}
              onClick={() => remove.mutate(event.id, { onSuccess: onDeleted })}
            >
              삭제하기
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" variant="outline" className="w-full border-destructive text-destructive" onClick={() => setConfirming(true)}>
          일정 삭제하기
        </Button>
      )}
      {remove.isError && (
        <p role="alert" className="text-label text-destructive">
          {remove.error instanceof ApiError && remove.error.status < 500
            ? remove.error.message
            : '삭제하지 못했어요. 잠시 뒤 다시 시도해 주세요.'}
        </p>
      )}
      <p className="text-caption text-muted-foreground">
        투표도 함께 지워져요. 출석 기록이 있는 일정은 삭제할 수 없어요.
      </p>
    </FormCard>
  )
}
