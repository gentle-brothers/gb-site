import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useAfterPartyResponse } from './hooks'

const OPTIONS = [
  { value: true, label: '참석' },
  { value: false, label: '불참' },
] as const

/** 뒤풀이 참석, 불참. 모임 투표보다 작게 한 줄로 두고, 누르면 바로 저장한다. */
export function AfterPartyChoice({
  eventId,
  value,
  onHero = false,
}: {
  eventId: string
  value: boolean | null
  /** 홈 상단의 네이비 면 위에 놓을 때 */
  onHero?: boolean
}) {
  const respond = useAfterPartyResponse()
  // 저장하는 동안에는 방금 누른 값을 보여 준다.
  const shown = respond.isPending ? respond.variables.attending : value
  return (
    <div className="flex flex-col gap-1.5">
      <div role="group" aria-label="뒤풀이 참석" className={cn('grid grid-cols-2 border', onHero ? 'border-hero-muted' : 'border-input')}>
        {OPTIONS.map((option) => (
          <button
            key={option.label}
            type="button"
            aria-pressed={shown === option.value}
            disabled={respond.isPending}
            onClick={() => shown !== option.value && respond.mutate({ id: eventId, attending: option.value })}
            className={cn(
              'h-11 border-l text-label outline-none first:border-l-0 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset',
              onHero ? 'border-hero-muted' : 'border-input',
              shown === option.value
                ? cn('font-bold', onHero ? 'bg-hero-foreground text-hero' : 'bg-primary text-primary-foreground')
                : cn('font-semibold', !onHero && 'bg-card'),
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      {respond.isError && (
        <p role="alert" className={cn('text-caption', onHero ? 'text-hero-accent' : 'text-destructive')}>
          {respond.error instanceof ApiError && respond.error.status < 500
            ? respond.error.message
            : '저장하지 못했어요. 다시 눌러 주세요.'}
        </p>
      )}
    </div>
  )
}
