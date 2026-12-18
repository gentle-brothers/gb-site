import { Link } from 'react-router'
import type { PostSummaryDto } from '@gentle-brothers/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { KIND_LABEL, postDate, targetLabel } from './format'

/** 글 하나. 안 읽은 공지는 앞에 점과 굵은 제목으로 알린다. */
function PostRow({ post, selected }: { post: PostSummaryDto; selected: boolean }) {
  const target = targetLabel(post)
  return (
    <li className="border-b border-border">
      <Link
        to={`/board/posts/${post.id}`}
        aria-current={selected ? 'true' : undefined}
        className={cn(
          'flex gap-2 bg-card py-3.5 pr-5 pl-3 outline-none hover:bg-accent focus-visible:bg-accent aria-[current=true]:bg-accent',
        )}
      >
        <span
          role={post.unread ? 'img' : undefined}
          aria-label={post.unread ? '안 읽음' : undefined}
          aria-hidden={post.unread ? undefined : true}
          className={cn('mt-2 size-2 shrink-0 rounded-full', post.unread ? 'bg-highlight' : 'bg-transparent')}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center gap-1.5">
            <Badge variant={post.kind === 'NOTICE' ? 'default' : 'outline'}>{KIND_LABEL[post.kind]}</Badge>
            {target && <Badge variant="outline" className="text-highlight-text">{target}</Badge>}
            <span className="ml-auto text-caption text-muted-foreground">{postDate(post.createdAt)}</span>
          </div>
          {post.title && (
            <span className={cn('text-body', post.unread ? 'font-extrabold' : 'font-semibold')}>{post.title}</span>
          )}
          <span className={cn('line-clamp-2 text-label font-normal', post.title ? 'text-muted-foreground' : 'text-foreground')}>
            {post.preview}
          </span>
          <span className="text-caption text-muted-foreground">
            {post.author.name}
            {post.author.partName && ` · ${post.author.partName}`}
          </span>
        </div>
      </Link>
    </li>
  )
}

export function PostList({
  items,
  selectedId,
  hasMore,
  loadingMore,
  onMore,
}: {
  items: PostSummaryDto[]
  selectedId?: string
  hasMore: boolean
  loadingMore: boolean
  onMore: () => void
}) {
  if (items.length === 0) {
    return <p className="px-5 py-10 text-center text-label font-normal text-muted-foreground">아직 올라온 글이 없어요.</p>
  }
  return (
    <>
      <ul className="border-t border-border">
        {items.map((post) => (
          <PostRow key={post.id} post={post} selected={post.id === selectedId} />
        ))}
      </ul>
      {hasMore && (
        <div className="p-4">
          <Button variant="outline" className="w-full" disabled={loadingMore} onClick={onMore}>
            더 보기
          </Button>
        </div>
      )}
    </>
  )
}
