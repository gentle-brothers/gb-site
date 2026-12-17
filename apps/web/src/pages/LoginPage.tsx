import { useEffect } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { Button, buttonVariants } from '@/components/ui/button'
import { loginUrl } from '@/features/auth/api'
import { useMe } from '@/features/auth/hooks'
import { stashedInviteCode, stashInviteCode } from '@/features/invite/pendingCode'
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
  const linkCode = params.get('code')
  const invited = Boolean(linkCode ?? stashedInviteCode())
  // 구글은 카카오톡 안의 브라우저에서 로그인을 거절한다.
  const inKakaoTalk = /KAKAOTALK/i.test(navigator.userAgent)

  useEffect(() => stashInviteCode(linkCode), [linkCode])

  if (me) return <Navigate to="/" replace />

  return (
    <main className="mx-auto flex min-h-dvh max-w-120 flex-col justify-center gap-10 px-5">
      <div className="space-y-3">
        <p className="text-caption font-semibold tracking-widest text-muted-foreground">
          GENTLE BROTHERS
        </p>
        <h1 className="text-title">젠틀브라더스</h1>
        <p className="text-label font-normal text-muted-foreground">
          초대받은 단원만 이용할 수 있어요.
        </p>
      </div>

      {message && (
        <p role="alert" className="text-label font-normal text-destructive">
          {message}
        </p>
      )}

      {/* 서버가 로그인 화면으로 리다이렉트하므로 fetch가 아니라 페이지 이동이다. */}
      <div className="flex flex-col gap-3">
        <a
          href={loginUrl('KAKAO')}
          className={cn(
            buttonVariants({ size: 'lg' }),
            'w-full bg-kakao text-kakao-foreground hover:bg-kakao/90',
          )}
        >
          카카오로 시작하기
        </a>
        {inKakaoTalk ? (
          <Button variant="outline" size="lg" className="w-full" disabled>
            구글로 시작하기
          </Button>
        ) : (
          <a
            href={loginUrl('GOOGLE')}
            className={cn(
              buttonVariants({ variant: 'outline', size: 'lg' }),
              'w-full',
            )}
          >
            구글로 시작하기
          </a>
        )}
        {inKakaoTalk && (
          <div className="flex flex-col gap-2 border border-border bg-card p-4">
            <p className="text-label">카카오톡 안에서는 구글 로그인이 안 돼요</p>
            <p className="text-caption font-normal text-muted-foreground">구글로 시작하려면 브라우저로 열어 주세요.</p>
            <Button
              onClick={() => {
                window.location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(window.location.href)}`
              }}
            >
              브라우저로 열기
            </Button>
          </div>
        )}
        {invited && (
          <p className="text-caption font-normal text-muted-foreground">
            초대 코드를 받았어요. 로그인하면 코드가 자동으로 입력돼요.
          </p>
        )}
      </div>
    </main>
  )
}
