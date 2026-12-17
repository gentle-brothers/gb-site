import { VoteResponse } from '@gentle-brothers/shared'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useVote } from './hooks'
import { VOTE_LABEL } from './labels'

/** 참석, 불참, 미정 한 줄. 누르면 바로 저장한다. */
export function VoteSegment({ eventId, value }: { eventId: string; value: VoteResponse | null }) {
  const vote = useVote()
  // 저장하는 동안에는 방금 누른 값을 보여 준다.
  const shown = vote.isPending ? vote.variables.response : value
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="참석 투표" className="grid grid-cols-3 border border-input">
        {Object.values(VoteResponse).map((response) => (
          <button
            key={response}
            type="button"
            aria-pressed={shown === response}
            disabled={vote.isPending}
            onClick={() => shown !== response && vote.mutate({ id: eventId, response })}
            className={cn(
              'h-13 border-l border-input text-body outline-none first:border-l-0 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset',
              shown === response ? 'bg-primary font-bold text-primary-foreground' : 'bg-card font-semibold',
            )}
          >
            {VOTE_LABEL[response]}
          </button>
        ))}
      </div>
      {vote.isError && (
        <p role="alert" className="text-caption text-destructive">
          {vote.error instanceof ApiError && vote.error.status < 500
            ? vote.error.message
            : '투표를 저장하지 못했어요. 다시 눌러 주세요.'}
        </p>
      )}
    </div>
  )
}
