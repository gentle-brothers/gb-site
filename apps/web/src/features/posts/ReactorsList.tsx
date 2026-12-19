import { useState } from 'react'
import { User } from 'lucide-react'
import type { PostReactionDto } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ResponsiveOverlay } from './ResponsiveOverlay'

/** 이모지별로 누른 사람 명단. 이름 · 악기 약어 순서로 보여 준다. */
function Reactors({ reactions }: { reactions: PostReactionDto[] }) {
  return (
    <Tabs defaultValue={reactions[0]?.emoji} className="gap-2">
      <TabsList variant="line" className="h-auto flex-wrap justify-start">
        {reactions.map((r) => (
          <TabsTrigger key={r.emoji} value={r.emoji} className="min-h-11 gap-1.5 px-3">
            <span aria-hidden className="text-body">{r.emoji}</span>
            <span className="tabular-nums">{r.count}</span>
          </TabsTrigger>
        ))}
      </TabsList>
      {reactions.map((r) => (
        <TabsContent key={r.emoji} value={r.emoji}>
          <p className="pb-1 text-caption text-muted-foreground">{r.count}명</p>
          <ul className="max-h-64 overflow-y-auto">
            {r.people.map((p) => (
              <li key={p.id} className="flex min-h-9 items-center border-b border-border py-1.5 text-label last:border-b-0">
                <span className="min-w-0">
                  <b className="font-bold">{p.name}</b>
                  {p.partLabel && <span className="font-normal text-muted-foreground"> · {p.partLabel}</span>}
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
