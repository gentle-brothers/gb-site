import { useMe } from '@/features/auth/hooks'

// 홈 화면(다음 일정, 투표, 입장 버튼)은 이후 이슈에서 구현한다. 지금은 네이비 면 레이아웃만 잡아 둔다.
export function HomePage() {
  const { data: me } = useMe()

  return (
    <section className="bg-hero px-5 pb-8 text-hero-foreground">
      <div className="flex h-14 items-center justify-between text-caption text-hero-muted">
        <span className="font-semibold tracking-widest">GENTLE BROTHERS</span>
      </div>
      <p className="mt-5 text-label text-hero-accent">환영해요</p>
      <h1 className="mt-2 text-title">{me?.name}님, 안녕하세요</h1>
      <p className="mt-2 text-label font-normal text-hero-muted">
        다음 모임과 출석은 곧 이곳에 보여요.
      </p>
    </section>
  )
}
