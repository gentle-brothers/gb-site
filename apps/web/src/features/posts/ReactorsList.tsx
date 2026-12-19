import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, User } from 'lucide-react'
import type { PostReactionDto } from '@gentle-brothers/shared'
import { MemberAvatar } from '@/components/MemberAvatar'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ResponsiveOverlay } from './ResponsiveOverlay'

/**
 * 한 줄로 가로 스크롤되는 탭 줄. 휴대폰은 손가락으로 밀고, 웹은 마우스를 올렸을 때만 좌우 화살표가 나온다.
 * 넘치지 않으면 화살표도 없다.
 */
function ScrollRow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ left: false, right: false })
  const measure = useCallback(() => {
    const el = ref.current
    if (!el) return
    setEdge({ left: el.scrollLeft > 1, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 })
  }, [])
  useEffect(() => {
    measure()
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [measure])
  const move = (dir: -1 | 1) => ref.current?.scrollBy({ left: dir * 160, behavior: 'smooth' })
  const arrow = 'absolute top-0 hidden h-11 w-8 items-center justify-center text-muted-foreground/70 hover:text-foreground md:group-hover/row:flex'
  return (
    <div className="group/row relative min-w-0">
      <div ref={ref} onScroll={measure} className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {children}
      </div>
      {edge.left && (
        <>
          <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-popover to-transparent" />
          <button type="button" aria-label="이전 이모지" onClick={() => move(-1)} className={`${arrow} left-0`}>
            <ChevronLeft aria-hidden className="size-5" />
          </button>
        </>
      )}
      {edge.right && (
        <>
          <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-popover to-transparent" />
          <button type="button" aria-label="다음 이모지" onClick={() => move(1)} className={`${arrow} right-0`}>
            <ChevronRight aria-hidden className="size-5" />
          </button>
        </>
      )}
    </div>
  )
}

/** 이모지별로 누른 사람 명단. 이름 · 악기 약어 순서로 보여 준다. */
function Reactors({ reactions }: { reactions: PostReactionDto[] }) {
  return (
    <Tabs defaultValue={reactions[0]?.emoji} className="min-w-0 gap-2">
      <ScrollRow>
      <TabsList variant="line" className="h-auto w-max justify-start">
        {reactions.map((r) => (
          <TabsTrigger key={r.emoji} value={r.emoji} className="min-h-11 shrink-0 gap-1.5 px-3">
            <span aria-hidden className="text-body">{r.emoji}</span>
            <span className="tabular-nums">{r.count}</span>
          </TabsTrigger>
        ))}
      </TabsList>
      </ScrollRow>
      {reactions.map((r) => (
        <TabsContent key={r.emoji} value={r.emoji}>
          <p className="pb-1 text-caption text-muted-foreground">{r.count}명</p>
          <ul className="max-h-64 overflow-y-auto">
            {r.people.map((p) => (
              <li key={p.id} className="flex min-h-9 items-center border-b border-border py-1.5 text-label last:border-b-0">
                <span className="flex min-w-0 items-center gap-2">
                  <MemberAvatar name={p.name} url={p.avatarUrl} size="sm" viewable />
                  <span className="min-w-0">
                    <b className="font-bold">{p.name}</b>
                    {p.partLabel && <span className="font-normal text-muted-foreground"> · {p.partLabel}</span>}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </TabsContent>
      ))}
    </Tabs>
  )
}

/** 사람 모양 버튼. 누르면 누가 어떤 이모지를 남겼는지 보여 준다. */
export function ReactorsButton({ reactions }: { reactions: PostReactionDto[] }) {
  const [open, setOpen] = useState(false)
  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={setOpen}
      title="반응한 사람"
      trigger={
        <Button variant="outline" size="icon" className="size-11 bg-card text-muted-foreground" aria-label="반응한 사람 보기">
          <User aria-hidden className="size-5" />
        </Button>
      }
    >
      <Reactors reactions={reactions} />
    </ResponsiveOverlay>
  )
}
