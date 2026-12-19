import { useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AuthProvider } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/PageHeader'
import { ContactSection } from '@/features/me/ContactSection'
import { MyAttendanceCard } from '@/features/attendance/MyAttendanceCard'
import { NoticePreferences } from '@/features/notifications/NoticePreferences'
import { NotificationSettings } from '@/features/notifications/NotificationSettings'
import { ApiError } from '@/lib/api'
import type { ThemePreference } from '@/lib/theme'
import { AvatarEditor } from '@/features/avatar/AvatarEditor'
import { meLabel, startLink } from '@/features/auth/api'
import {
  useAccounts,
  useLogout,
  useMe,
  useUnlinkAccount,
} from '@/features/auth/hooks'
import { useTheme } from '@/features/theme/useTheme'
import { isStaffRole } from '@/app/navItems'
import { cn } from '@/lib/utils'

const PROVIDERS: { provider: AuthProvider; label: string }[] = [
  { provider: AuthProvider.KAKAO, label: '카카오' },
  { provider: AuthProvider.GOOGLE, label: '구글' },
]

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: '시스템 설정' },
  { value: 'light', label: '라이트' },
  { value: 'dark', label: '다크' },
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
  const logout = useLogout()
  const { preference, setPreference } = useTheme()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()

  const errorKey = params.get('error')
  const linked = params.get('linked')

  // 안내 문구를 한 번 보여준 뒤 주소에서 지운다. (새로고침해도 계속 뜨지 않게)
  useEffect(() => {
    if (!errorKey && !linked) return
    const timer = setTimeout(() => setParams({}, { replace: true }), 6000)
    return () => clearTimeout(timer)
  }, [errorKey, linked, setParams])

  // 운영진 PC 화면은 넓으므로 폭을 묶고 두 단으로 나눈다. 단원 화면은 이미 좁다.
  const staff = isStaffRole(me?.role)
  const linkedSet = new Set(accounts?.map((a) => a.provider))
  const onlyOne = linkedSet.size <= 1

  const unlinkError =
    unlink.error instanceof ApiError && unlink.error.status === 409
      ? '마지막 로그인 수단은 해제할 수 없어요.'
      : unlink.error
        ? '해제하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
        : null

  return (
    <div className={cn(staff && 'mx-auto w-full max-w-4xl')}>
      <PageHeader
        title="내 정보"
        description={meLabel(me)}
        leading={me && <AvatarEditor name={me.name} url={me.avatarUrl} />}
      />

      <div className={cn('flex flex-col gap-10 px-5 pb-10', staff && 'md:grid md:grid-cols-2 md:items-start md:gap-8')}>
        <div className="flex flex-col gap-10">
          {me && <MyAttendanceCard />}

          {me?.isPartLeader && (
            <Button variant="outline" className="w-full" nativeButton={false} render={<Link to="/attendance-requests" />}>
              임시 출석 승인 보기
            </Button>
          )}

          <NotificationSettings />
          <NoticePreferences />

          {me && <ContactSection />}
        </div>

        <div className="flex flex-col gap-10">
          <section className="space-y-4">
            <h2 className="text-heading">로그인 수단</h2>

            {linked && (
              <p role="status" className="text-label font-normal">
                로그인 수단을 연결했어요.
              </p>
            )}
            {errorKey && (
              <p role="alert" className="text-label font-normal text-destructive">
                {MESSAGES[errorKey] ?? '연결하지 못했어요. 다시 시도해 주세요.'}
              </p>
            )}
            {unlinkError && (
              <p role="alert" className="text-label font-normal text-destructive">
                {unlinkError}
              </p>
            )}

            <ul className="divide-y divide-border border border-border bg-card">
              {PROVIDERS.map(({ provider, label }) => {
                const isLinked = linkedSet.has(provider)
                return (
                  <li
                    key={provider}
                    className="flex items-center justify-between gap-3 p-4"
                  >
                    <div>
                      <p className="text-body font-semibold">{label}</p>
                      <p className="text-caption text-muted-foreground">
                        {isPending ? '확인 중' : isLinked ? '연결됨' : '연결 안 됨'}
                      </p>
                    </div>
                    {isLinked ? (
                      <Button
                        variant="outline"
                        // 마지막 하나는 해제할 수 없다. 서버도 막는다.
                        disabled={onlyOne || unlink.isPending}
                        onClick={() => unlink.mutate(provider)}
                      >
                        해제하기
                      </Button>
                    ) : (
                      <Button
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
              <p className="text-caption text-muted-foreground">
                마지막 로그인 수단은 해제할 수 없어요. 다른 수단을 연결하면 해제할 수 있어요.
              </p>
            )}
          </section>

          <section className="space-y-4">
            <h2 className="text-heading">화면 모드</h2>
            <div role="radiogroup" aria-label="화면 모드" className="flex">
              {THEMES.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={preference === value}
                  onClick={() => setPreference(value)}
                  className="h-12 flex-1 border border-border text-label text-muted-foreground not-first:border-l-0 aria-checked:border-primary aria-checked:bg-primary aria-checked:text-primary-foreground"
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          <Button
            variant="outline"
            className="w-full"
            disabled={logout.isPending}
            onClick={() =>
              logout.mutate(undefined, {
                onSuccess: () => navigate('/login', { replace: true }),
              })
            }
          >
            로그아웃하기
          </Button>
        </div>
      </div>
    </div>
  )
}
