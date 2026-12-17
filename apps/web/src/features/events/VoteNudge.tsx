import { useState } from 'react'
import { VOTE_NUDGE_COOLDOWN_MIN, type EventDetailDto } from '@gentle-brothers/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'
import { useNow } from '@/features/attendance/hooks'
import { ApiError } from '@/lib/api'
import { postVoteNudge } from './api'
import { toKstParts } from './labels'

const time = (at: number) => toKstParts(new Date(at).toISOString()).time

/** 미투표자에게 알림 보내기. 보낼 수 있는 사람에게만, 시작 전이고 미투표자가 있을 때 나온다. */
export function VoteNudge({ event }: { event: EventDetailDto }) {
  const now = useNow()
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const send = useMutation({
    mutationFn: () => postVoteNudge(event.id),
    onError: (error) => {
      const reason = error instanceof ApiError && error.status < 500 ? error.message : null
      toast.add({ title: reason ?? '보내지 못했어요. 잠시 뒤 다시 눌러 주세요.', priority: 'high' })
    },
    onSettled: () => {
      setConfirming(false)
      return queryClient.invalidateQueries({ queryKey: ['events'] })
    },
  })

  const { voteNudge, votes } = event
  if (!voteNudge || Date.parse(event.startsAt) <= now) return null
  const { last } = voteNudge
  const nextAt = last ? Date.parse(last.sentAt) + VOTE_NUDGE_COOLDOWN_MIN * 60_000 : 0

  if (last && now < nextAt) {
    return (
      <div className="flex flex-col gap-2">
        <Button variant="outline" disabled className="h-auto min-h-12 whitespace-normal">
          {time(Date.parse(last.sentAt))}에 보냈어요 · {time(nextAt)}부터 다시 가능
        </Button>
        <p role="status" className="text-caption text-muted-foreground">
          {last.total}명 중 <b className="text-foreground">{last.reached}명에게</b> 보냈어요.
          {last.total > last.reached && ` ${last.total - last.reached}명은 알림이 가지 않았어요.`}
        </p>
      </div>
    )
  }
  if (votes.none === 0) return null

  return (
    <>
      <Button variant="outline" onClick={() => setConfirming(true)}>
        미투표자 {votes.none}명에게 알림 보내기
      </Button>
      {confirming && (
        <Dialog open onOpenChange={(open) => !open && setConfirming(false)}>
          <DialogContent className="content-start rounded-none max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:max-w-full max-md:translate-x-0 max-md:translate-y-0">
            <DialogTitle>알림을 보낼까요?</DialogTitle>
            <DialogDescription>
              아직 투표하지 않은 {votes.none}명에게 보내요. 보낸 뒤 1시간 동안은 다시 보낼 수 없어요.
            </DialogDescription>
            <Button disabled={send.isPending} onClick={() => send.mutate()}>
              보내기
            </Button>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              닫기
            </Button>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
