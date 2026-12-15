import { Navigate, useSearchParams } from 'react-router'
import { buttonVariants } from '@/components/ui/button'
import { loginUrl } from '@/features/auth/api'
import { useMe } from '@/features/auth/hooks'
import { cn } from '@/lib/utils'

const ERROR_MESSAGES: Record<string, string> = {
  cancelled: '로그인을 취소했어요. 다시 시도해 주세요.',
  invalid_state: '로그인 확인에 실패했어요. 다시 시도해 주세요.',
  left: '탈단 처리된 계정이에요. 운영진에게 문의해 주세요.',
  provider_failed: '로그인 서비스와 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
}

export function LoginPage() {
  const { data: me } = useMe()
  const [params] = useSearchParams()
  const errorKey = params.get('error')
  const message = errorKey ? ERROR_MESSAGES[errorKey] : undefined

  if (me) return <Navigate to="/" replace />

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-8 px-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">젠틀브라더스</h1>
        <p className="text-sm text-muted-foreground">
          일정 확인과 출석을 한 곳에서 해요.
        </p>
      </div>

      {message && (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}

      {/* 서버가 로그인 화면으로 리다이렉트하므로 fetch가 아니라 페이지 이동이다. */}
      <div className="flex flex-col gap-3">
        <a
          href={loginUrl('KAKAO')}
          className={cn(
            buttonVariants({ size: 'lg' }),
            'h-11 w-full bg-kakao text-kakao-foreground hover:bg-kakao/90',
          )}
        >
          카카오로 시작하기
        </a>
        <a
          href={loginUrl('GOOGLE')}
          className={cn(
            buttonVariants({ variant: 'outline', size: 'lg' }),
            'h-11 w-full',
          )}
        >
          구글로 시작하기
        </a>
      </div>
    </main>
  )
}
