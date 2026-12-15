import { Link, useNavigate } from 'react-router'
import { Button, buttonVariants } from '@/components/ui/button'
import { useLogout, useMe } from '@/features/auth/hooks'

// 홈 화면(다음 일정, 투표, 출석)은 이후 이슈에서 구현한다.
export function HomePage() {
  const { data: me } = useMe()
  const logout = useLogout()
  const navigate = useNavigate()

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6">
      <h1 className="text-xl font-semibold">{me?.name}님, 안녕하세요</h1>
      <Link
        to="/me"
        className={buttonVariants({ variant: 'outline', className: 'h-11' })}
      >
        내 정보 보기
      </Link>
      <Button
        variant="outline"
        className="h-11"
        disabled={logout.isPending}
        onClick={() =>
          logout.mutate(undefined, {
            onSuccess: () => navigate('/login', { replace: true }),
          })
        }
      >
        로그아웃하기
      </Button>
    </main>
  )
}
