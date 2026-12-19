import { useRef, useState } from 'react'
import { SmilePlus } from 'lucide-react'
import { EmojiPicker } from 'frimousse'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ResponsiveOverlay } from './ResponsiveOverlay'

/** 점선 칩. 고른 이모지를 선택창 위에 배경 없이 띄워 보여 준다. */
function Tray({ emojis, onDark }: { emojis: string[]; onDark?: boolean }) {
  if (emojis.length === 0) return null
  return (
    <div className="flex flex-wrap gap-1.5" aria-hidden>
      {emojis.map((e) => (
        <span
          key={e}
          className={cn(
            'flex size-9 items-center justify-center border border-dashed text-heading',
            onDark ? 'border-primary-foreground' : 'border-primary',
          )}
        >
          {e}
        </span>
      ))}
    </div>
  )
}

/** 카테고리 탭 아이콘. 순서는 emojibase 그룹 순서(표정, 사람, 동물, 음식, 장소, 활동, 사물, 기호, 깃발)다. */
const CATEGORY_TABS = [
  { icon: '😀', label: '표정' },
  { icon: '👋', label: '사람' },
  { icon: '🐶', label: '동물' },
  { icon: '🍔', label: '음식' },
  { icon: '🚗', label: '장소' },
  { icon: '⚽', label: '활동' },
  { icon: '💡', label: '사물' },
  { icon: '❤️', label: '기호' },
  { icon: '🏳️', label: '깃발' },
]

function Grid({ picked, onToggle }: { picked: string[]; onToggle: (emoji: string) => void }) {
  const viewport = useRef<HTMLDivElement>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState(0)

  const categories = () => Array.from(viewport.current?.querySelectorAll<HTMLElement>('[frimousse-category]') ?? [])
  const goTo = (index: number) => {
    const el = categories()[index]
    if (el) viewport.current?.scrollTo({ top: el.offsetTop, behavior: 'instant' })
    setCategory(index)
  }
  const onScroll = () => {
    const top = (viewport.current?.scrollTop ?? 0) + 1
    let current = 0
    categories().forEach((el, i) => {
      if (el.offsetTop <= top) current = i
    })
    setCategory(current)
  }

  return (
    <EmojiPicker.Root
      locale="ko"
      columns={8}
      emojibaseUrl="/emojibase"
      onEmojiSelect={({ emoji }) => onToggle(emoji)}
      className="flex h-72 flex-col gap-2"
    >
      <EmojiPicker.Search
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="이모지 검색"
        className="h-10 border border-input bg-card px-3 text-label outline-none focus-visible:border-ring"
      />
      {search === '' && (
        <div className="flex border-b border-border" role="tablist" aria-label="이모지 종류">
          {CATEGORY_TABS.map((tab, i) => (
            <button
              key={tab.label}
              type="button"
              role="tab"
              aria-selected={category === i}
              aria-label={tab.label}
              onClick={() => goTo(i)}
              className={cn(
                'flex h-10 flex-1 items-center justify-center border-b-2 text-body',
                category === i ? 'border-primary' : 'border-transparent opacity-60',
              )}
            >
              {tab.icon}
            </button>
          ))}
        </div>
      )}
      <EmojiPicker.Viewport ref={viewport} onScroll={onScroll} className="min-h-0 flex-1 outline-none">
        <EmojiPicker.Loading>
          <span className="text-caption text-muted-foreground">이모지를 불러오고 있어요</span>
        </EmojiPicker.Loading>
        <EmojiPicker.Empty>
          <span className="text-caption text-muted-foreground">찾는 이모지가 없어요</span>
        </EmojiPicker.Empty>
        <EmojiPicker.List
          components={{
            CategoryHeader: ({ category, ...props }) => (
              <div {...props} className="bg-popover px-1 py-1.5 text-caption font-semibold text-muted-foreground">
                {category.label}
              </div>
            ),
            Emoji: ({ emoji, ...props }) => (
              <button
                {...props}
                className={cn(
                  'flex size-10 items-center justify-center text-[1.375rem] data-[active]:bg-secondary',
                  picked.includes(emoji.emoji) && 'outline outline-2 -outline-offset-2 outline-primary',
                )}
              >
                {emoji.emoji}
              </button>
            ),
          }}
        />
      </EmojiPicker.Viewport>
    </EmojiPicker.Root>
  )
}


export function ReactionPicker({ onConfirm }: { onConfirm: (emojis: string[]) => void }) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<string[]>([])

  const change = (next: boolean) => {
    setOpen(next)
    if (!next) setPicked([])
  }
  const toggle = (emoji: string) => setPicked((cur) => (cur.includes(emoji) ? cur.filter((e) => e !== emoji) : [...cur, emoji]))
  const confirm = () => {
    onConfirm(picked)
    change(false)
  }
  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={change}
      title="반응 남기기"
      trigger={
        <Button variant="outline" size="icon" className="size-11 bg-card text-muted-foreground" aria-label="반응 남기기">
          <SmilePlus aria-hidden className="size-5" />
        </Button>
      }
      floating={<Tray emojis={picked} />}
      floatingOnDark={<Tray emojis={picked} onDark />}
    >
      <Grid picked={picked} onToggle={toggle} />
      <Button className="h-11 w-full" disabled={picked.length === 0} onClick={confirm}>
        {picked.length}개 남기기
      </Button>
    </ResponsiveOverlay>
  )
}
