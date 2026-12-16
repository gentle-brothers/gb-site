import { useState } from 'react'
import type { EventDto } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { FormCard } from '@/features/registration/FormCard'
import { useCancelEvent } from './hooks'

/** 수정 화면의 복제와 취소. 취소해도 지우지 않는다. */
export function ManageEvent({ event, onDuplicate }: { event: EventDto; onDuplicate: () => void }) {
  const cancel = useCancelEvent()
  const [confirming, setConfirming] = useState(false)

  return (
    <FormCard title="일정 관리">
      <Button type="button" variant="outline" className="w-full" onClick={onDuplicate}>
        복제해서 만들기
      </Button>
      <p className="text-caption text-muted-foreground">
        내용을 그대로 가져와 새 일정을 만들어요. 날짜만 바꾸면 돼요.
      </p>
      {!event.canceledAt && (
        <>
          {confirming ? (
            <div role="alertdialog" aria-label="일정 취소 확인" className="flex flex-col gap-3 border border-destructive p-3">
              <p className="text-label">이 일정을 취소할까요? 되돌릴 수 없어요.</p>
              <div className="flex gap-2">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setConfirming(false)}>
                  닫기
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 border-destructive text-destructive"
                  disabled={cancel.isPending}
                  onClick={() => cancel.mutate(event.id, { onSuccess: () => setConfirming(false) })}
                >
                  취소하기
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" variant="outline" className="w-full border-destructive text-destructive" onClick={() => setConfirming(true)}>
              일정 취소하기
            </Button>
          )}
          {cancel.isError && (
            <p role="alert" className="text-label text-destructive">취소하지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>
          )}
          <p className="text-caption text-muted-foreground">
            취소해도 지워지지 않고 목록에 "취소됨"으로 남아요. 투표와 입장은 막혀요.
          </p>
        </>
      )}
    </FormCard>
  )
}
