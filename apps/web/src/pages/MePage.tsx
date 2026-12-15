import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AuthProvider } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api'
import { startLink } from '@/features/auth/api'
import {
  useAccounts,
  useMe,
  useUnlinkAccount,
} from '@/features/auth/hooks'

const PROVIDERS: { provider: AuthProvider; label: string }[] = [
  { provider: AuthProvider.KAKAO, label: '카카오' },
  { provider: AuthProvider.GOOGLE, label: '구글' },
]

const MESSAGES: Record<string, string> = {
  ACCOUNT_ALREADY_LINKED: '이미 다른 단원에 연결된 계정이라 연결할 수 없어요.',
  PROVIDER_ALREADY_LINKED: '이미 같은 로그인 수단이 연결되어 있어요.',
  cancelled: '연결을 취소했어요.',
  invalid_state: '연결 확인에 실패했어요. 다시 시도해 주세요.',
  link_expired: '연결 시간이 지났어요. 다시 시도해 주세요.',
  provider_failed: '로그인 서비스와 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
}

export function MePage() {
  const { data: me } = useMe()
  const { data: accounts, isPending } = useAccounts()
  const unlink = useUnlinkAccount()
  const [params, setParams] = useSearchParams()

  const errorKey = params.get('error')
  const linked = params.get('linked')

  // 안내 문구를 한 번 보여준 뒤 주소에서 지운다. (새로고침해도 계속 뜨지 않게)
  useEffect(() => {
    if (!errorKey && !linked) return
    const timer = setTimeout(() => setParams({}, { replace: true }), 6000)
    return () => clearTimeout(timer)
  }, [errorKey, linked, setParams])

  const linkedSet = new Set(accounts?.map((a) => a.provider))
  const onlyOne = linkedSet.size <= 1

  const unlinkError =
    unlink.error instanceof ApiError && unlink.error.status === 409
      ? '마지막 로그인 수단은 해제할 수 없어요.'
      : unlink.error
        ? '해제하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
        : null

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col gap-8 px-6 py-10">
      <div className="space-y-1">
        <Link to="/" className="text-sm text-muted-foreground">
          홈으로 돌아가기
        </Link>
        <h1 className="text-xl font-semibold">내 정보</h1>
        <p className="text-sm text-muted-foreground">{me?.name}</p>
      </div>

      <section className="space-y-4">
        <h2 className="text-base font-medium">로그인 수단</h2>

        {linked && (
          <p role="status" className="text-sm">
            로그인 수단을 연결했어요.
          </p>
        )}
        {errorKey && (
          <p role="alert" className="text-sm text-destructive">
            {MESSAGES[errorKey] ?? '연결하지 못했어요. 다시 시도해 주세요.'}
          </p>
        )}
        {unlinkError && (
          <p role="alert" className="text-sm text-destructive">
            {unlinkError}
          </p>
        )}

        <ul className="divide-y rounded-lg border">
          {PROVIDERS.map(({ provider, label }) => {
            const isLinked = linkedSet.has(provider)
            return (
              <li
                key={provider}
                className="flex items-center justify-between gap-3 p-4"
              >
                <div>
                  <p className="font-medium">{label}</p>
                  <p className="text-sm text-muted-foreground">
                    {isPending ? '확인 중' : isLinked ? '연결됨' : '연결 안 됨'}
                  </p>
                </div>
                {isLinked ? (
                  <Button
                    variant="outline"
                    className="h-11"
                    // 마지막 하나는 해제할 수 없다. 서버도 막는다.
                    disabled={onlyOne || unlink.isPending}
                    onClick={() => unlink.mutate(provider)}
                  >
                    해제하기
                  </Button>
                ) : (
                  <Button
                    className="h-11"
                    disabled={isPending}
                    onClick={() => void startLink(provider)}
                  >
                    연결하기
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
        {onlyOne && !isPending && (
          <p className="text-sm text-muted-foreground">
            마지막 로그인 수단은 해제할 수 없어요. 다른 수단을 연결하면 해제할 수 있어요.
          </p>
        )}
      </section>
    </main>
  )
}
