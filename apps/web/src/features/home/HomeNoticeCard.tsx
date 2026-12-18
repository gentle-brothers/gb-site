import { Link } from 'react-router'
import { usePostsHome } from '@/features/posts/hooks'
import { postDate } from '@/features/posts/format'
import { cn } from '@/lib/utils'

/** 홈의 최근 공지(HOME-01). 안 읽은 공지가 있으면 왼쪽 선과 점이 켜진다. 공지가 없으면 그리지 않는다. */
export function HomeNoticeCard() {
  const { data } = usePostsHome()
  const notice = data?.latestNotice
  if (!notice) return null
  const unread = notice.unread
  return (
    <Link
      to={`/board/posts/${notice.id}`}
      className={cn(
        'flex flex-col gap-1.5 border border-l-[3px] border-border bg-card px-4 py-3.5 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50',
        unread ? 'border-l-highlight' : 'border-l-border',
      )}
    >
      <span className="flex items-center gap-2">
        <b className="text-label font-bold">최근 공지</b>
        {unread && <span role="img" aria-label="안 읽음" className="size-2 rounded-full bg-highlight" />}
        {data.unreadCount > 1 && (
          <span className="text-caption font-bold text-highlight-text">안 읽은 공지 {data.unreadCount}개</span>
        )}
        <span className="ml-auto text-caption font-normal text-muted-foreground">{postDate(notice.createdAt)}</span>
      </span>
      <span className={cn('text-body', unread ? 'font-extrabold' : 'font-semibold')}>{notice.title}</span>
      <span className="truncate text-label font-normal text-muted-foreground">{notice.preview}</span>
      <span className="flex min-h-7 items-center text-caption font-bold text-highlight-text">게시판에서 더 보기 →</span>
    </Link>
  )
}
