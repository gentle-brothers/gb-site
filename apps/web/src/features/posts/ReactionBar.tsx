import type { PostDetailDto } from '@gentle-brothers/shared'
import { Toggle } from '@/components/ui/toggle'
import { useReact } from './hooks'
import { ReactionPicker } from './ReactionPicker'
import { ReactorsButton } from './ReactorsList'

/** 글 아래 이모지 반응. 처음에는 추가 버튼만 있고, 남긴 이모지는 숫자와 함께 쌓인다. */
export function ReactionBar({ post }: { post: PostDetailDto }) {
  const react = useReact(post.id)
  return (
    <div role="group" aria-label="반응" className="flex flex-wrap items-center gap-2">
      {post.reactions.map((r) => (
        <Toggle
          key={r.emoji}
          variant="outline"
          pressed={r.mine}
          aria-label={`${r.emoji} ${r.count}명`}
          onPressedChange={(on) => react.mutate(on ? { add: [r.emoji], remove: [] } : { add: [], remove: [r.emoji] })}
          className="gap-1.5 bg-card px-2.5"
        >
          <span aria-hidden className="text-body">{r.emoji}</span>
          <span className="text-label tabular-nums">{r.count}</span>
        </Toggle>
      ))}
      <ReactionPicker onConfirm={(emojis) => react.mutate({ add: emojis, remove: [] })} />
      {post.reactions.length > 0 && <ReactorsButton reactions={post.reactions} />}
    </div>
  )
}

