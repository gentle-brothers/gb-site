import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { useLogout } from '@/features/auth/hooks'
import { cn } from '@/lib/utils'

const STEPS = ['1 로그인', '2 코드 입력', '3 정보 작성']

/** 코드 입력과 정보 작성 화면의 공통 틀. 가입을 마치기 전에는 하단 탭이 없고 로그아웃만 둔다. */
export function InviteLayout({ step, children }: { step: 1 | 2; children: ReactNode }) {
  const logout = useLogout()
  const navigate = useNavigate()

  return (
    <div className="mx-auto min-h-dvh max-w-120 pb-10 md:pt-8">
      <header className="flex h-14 items-center justify-between pr-2 pl-5">
        <span className="text-caption font-semibold tracking-widest text-muted-foreground">GENTLE BROTHERS</span>
        <Button
          variant="ghost"
          size="sm"
          disabled={logout.isPending}
          onClick={() => logout.mutate(undefined, { onSuccess: () => navigate('/login', { replace: true }) })}
        >
          로그아웃
        </Button>
      </header>
      <ol aria-label="진행 단계" className="flex gap-1.5 px-5 pb-6">
        {STEPS.map((label, index) => (
          <li key={label} aria-current={index === step ? 'step' : undefined} className="flex-1">
            <span className={cn('block h-1', index < step ? 'bg-foreground' : index === step ? 'bg-highlight' : 'bg-border')} />
            <span className={cn('mt-1.5 block text-caption', index <= step ? 'font-semibold' : 'text-muted-foreground')}>
              {label}
            </span>
          </li>
        ))}
      </ol>
      {children}
    </div>
  )
}
