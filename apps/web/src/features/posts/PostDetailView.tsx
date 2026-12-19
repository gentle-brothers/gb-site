import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { PostDetailDto } from '@gentle-brothers/shared'
import { EllipsisVerticalIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { toast } from '@/components/ui/toast'
import { useDeletePost, useMarkRead, usePostReads } from './hooks'
import { PostReaders } from './PostReaders'
import { MemberAvatar } from '@/components/MemberAvatar'
import { CommentSection } from './CommentSection'
import { ReactionBar } from './ReactionBar'
import { KIND_LABEL, postDateTime, targetLabel } from './format'

/**
 * 글 보기(PO-03). 본문은 흰 카드 안에 둔다. 고치기와 지우기는 오른쪽 위 ⋮ 메뉴에 모은다.
 * 본문 HTML은 서버가 저장할 때 허용한 태그만 남긴 것이다.
 */
export function PostDetailView({
  post,
  onDeleted,
  inlineReaders,
}: {
  post: PostDetailDto
  onDeleted: () => void
  /** PC 나란히 보기에서는 읽은 사람을 글 아래에 바로 펼친다. 휴대폰은 따로 화면으로 간다. */
  inlineReaders: boolean
}) {
  const [confirming, setConfirming] = useState(false)
  const remove = useDeletePost()
  const target = targetLabel(post)
  const isNotice = post.kind === 'NOTICE'
  const markRead = useMarkRead()
  const reads = usePostReads(post.id, isNotice && !inlineReaders)

  // 공지를 열면 읽음이 남는다(내가 쓴 글과 대상이 아닌 경우는 서버가 무시한다).
  const { mutate } = markRead
  useEffect(() => {
    if (isNotice) mutate(post.id)
  }, [isNotice, post.id, mutate])

  return (
    <article className="flex flex-col gap-4">
      <header className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex gap-1.5">
            <Badge variant={post.kind === 'NOTICE' ? 'default' : 'outline'}>{KIND_LABEL[post.kind]}</Badge>
            {target && <Badge variant="outline" className="text-highlight-text">{target}</Badge>}
          </div>
          {post.title && <h1 className="text-heading md:text-title">{post.title}</h1>}
          <div className="flex items-center gap-2 text-caption text-muted-foreground">
            <MemberAvatar name={post.author.name} url={post.author.avatarUrl} size="sm" viewable />
            <p>
              {post.author.name}
              {post.author.partName && ` · ${post.author.partName}`} · {postDateTime(post.createdAt)}
              {post.editedAt && ' · 수정됨'}
            </p>
          </div>
        </div>
        {(post.canEdit || post.canDelete) && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="ghost" size="icon" aria-label="글 메뉴" className="-mt-1 -mr-2 shrink-0" />}
            >
              <EllipsisVerticalIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {post.canEdit && (
                <DropdownMenuItem render={<Link to={`/board/posts/${post.id}/edit`} />}>수정하기</DropdownMenuItem>
              )}
              {post.canDelete && (
                <DropdownMenuItem variant="destructive" onClick={() => setConfirming(true)}>
                  삭제하기
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>

      <div
        className="post-content border border-border bg-card p-4"
        dangerouslySetInnerHTML={{ __html: post.body }}
      />

      <ReactionBar post={post} />

      <CommentSection postId={post.id} />

      {isNotice && inlineReaders && <PostReaders postId={post.id} maxHeight />}
      {isNotice && !inlineReaders && reads.data && (
        <Link
          to={`/board/posts/${post.id}/reads`}
          className="flex min-h-11 items-center justify-between border border-border bg-card px-4 text-label"
        >
          <span>
            <b className="font-bold">읽음 {reads.data.readCount}/{reads.data.targetCount}명</b>
          </span>
          <span className="font-bold text-highlight-text">읽은 사람 보기 ›</span>
        </Link>
      )}

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>이 글을 지울까요?</DialogTitle>
            <DialogDescription>지우면 되돌릴 수 없어요. 읽음 기록도 함께 지워져요.</DialogDescription>
          </DialogHeader>
          {remove.isError && (
            <p role="alert" className="text-label text-destructive">지우지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>취소</Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(post.id, {
                  onSuccess: () => {
                    setConfirming(false)
                    toast.add({ title: '지웠어요' })
                    onDeleted()
                  },
                })
              }
            >
              삭제하기
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </article>
  )
}
