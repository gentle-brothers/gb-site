import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { useLogout } from '@/features/auth/hooks'
import { cn } from '@/lib/utils'

type Step = 'apply' | 'waiting' | 'rejected'

const STEPS: Record<Step, { label: string; tone: string }[]> = {
  apply: [
    { label: '1 신청', tone: 'current' },
    { label: '2 승인 대기', tone: 'todo' },
    { label: '3 이용 시작', tone: 'todo' },
  ],
  waiting: [
    { label: '1 신청', tone: 'done' },
    { label: '2 승인 대기', tone: 'current' },
    { label: '3 이용 시작', tone: 'todo' },
  ],
  rejected: [
    { label: '1 신청', tone: 'done' },
    { label: '2 반려', tone: 'error' },
    { label: '3 이용 시작', tone: 'todo' },
  ],
}

const bar: Record<string, string> = {
  done: 'bg-foreground',
  current: 'bg-highlight',
  error: 'bg-destructive',
  todo: 'bg-border',
}

/** 가입 신청과 승인 대기 화면의 공통 틀. 승인 전에는 하단 탭이 없고 로그아웃만 둔다. */
export function SignupLayout({
  step,
  children,
}: {
  step: Step
  children: ReactNode
}) {
  const logout = useLogout()
  const navigate = useNavigate()

  return (
    <div className="mx-auto min-h-dvh max-w-120 pb-10 md:pt-8">
      <header className="flex h-14 items-center justify-between pr-2 pl-5">
        <span className="text-caption font-semibold tracking-widest text-muted-foreground">
          GENTLE BROTHERS
        </span>
        <Button
          variant="ghost"
          size="sm"
          disabled={logout.isPending}
          onClick={() =>
            logout.mutate(undefined, {
              onSuccess: () => navigate('/login', { replace: true }),
            })
          }
        >
          로그아웃
        </Button>
      </header>
      <ol aria-label="진행 단계" className="flex gap-1.5 px-5 pb-6">
        {STEPS[step].map(({ label, tone }) => (
          <li
            key={label}
            aria-current={tone === 'current' || tone === 'error' ? 'step' : undefined}
            className="flex-1"
          >
            <span className={cn('block h-1', bar[tone])} />
            <span
              className={cn(
                'mt-1.5 block text-caption',
                tone === 'error'
                  ? 'font-semibold text-destructive'
                  : tone === 'todo'
                    ? 'text-muted-foreground'
                    : 'font-semibold',
              )}
            >
              {label}
            </span>
          </li>
        ))}
      </ol>
      {children}
    </div>
  )
}
