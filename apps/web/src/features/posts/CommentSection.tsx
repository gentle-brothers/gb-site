import { useRef, useState } from 'react'
import { MessageCirclePlusIcon, SendIcon, ThumbsDownIcon, ThumbsUpIcon } from 'lucide-react'
import { COMMENT_MAX_LENGTH, type PostCommentDto } from '@gentle-brothers/shared'
import { MemberAvatar } from '@/components/MemberAvatar'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import { postDateTime } from './format'
import { useComments, useCreateComment, useDeleteComment, useSetCommentHidden, useVoteComment } from './hooks'

type Confirm = { kind: 'delete' | 'hide'; comment: PostCommentDto } | null

/** 글 아래 댓글. 답글은 한 단계만이고, 입력창은 화면 아래에 붙는다. */
export function CommentSection({ postId }: { postId: string }) {
  const comments = useComments(postId)
  const create = useCreateComment(postId)
  const remove = useDeleteComment(postId)
  const hide = useSetCommentHidden(postId)
  const vote = useVoteComment(postId)
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState<PostCommentDto | null>(null)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const input = useRef<HTMLTextAreaElement>(null)

  const total = (comments.data ?? []).reduce((n, c) => n + (c.status === 'DELETED' ? 0 : 1) + c.replies.length, 0)
  const trimmed = text.trim()

  const send = () => {
    if (!trimmed || create.isPending) return
    create.mutate(
      { body: trimmed, parentId: replyTo?.id },
      {
        onSuccess: () => {
          setText('')
          setReplyTo(null)
        },
        onError: () => toast.add({ title: '댓글을 남기지 못했어요. 다시 시도해 주세요.', priority: 'high' }),
      },
    )
  }
  const startReply = (comment: PostCommentDto) => {
    setReplyTo(comment)
    input.current?.focus()
  }
  const runConfirm = () => {
    if (!confirm) return
    const { kind, comment } = confirm
    const done = () => setConfirm(null)
    const failed = () => toast.add({ title: '처리하지 못했어요. 다시 시도해 주세요.', priority: 'high' })
    if (kind === 'delete') remove.mutate(comment.id, { onSuccess: done, onError: failed })
    else hide.mutate({ commentId: comment.id, hidden: true }, { onSuccess: done, onError: failed })
  }

  const item = (c: PostCommentDto, isReply: boolean) => (
    <CommentItem
      key={c.id}
      comment={c}
      isReply={isReply}
      onVote={(v) => vote.mutate({ commentId: c.id, vote: v })}
      onReply={() => startReply(c)}
      onDelete={() => setConfirm({ kind: 'delete', comment: c })}
      onHide={() => setConfirm({ kind: 'hide', comment: c })}
      onUnhide={() => hide.mutate({ commentId: c.id, hidden: false })}
    />
  )

  return (
    <section aria-label="댓글" className="flex flex-col">
      <h2 className="pb-1 text-heading">댓글 {total}</h2>
      {comments.isPending ? (
        <p className="py-6 text-center text-label font-normal text-muted-foreground">불러오는 중이에요.</p>
      ) : comments.isError ? (
        <div className="flex flex-col items-start gap-3 py-4">
          <p role="alert" className="text-label text-destructive">댓글을 불러오지 못했어요.</p>
          <Button variant="outline" onClick={() => void comments.refetch()}>다시 불러오기</Button>
        </div>
      ) : comments.data.length === 0 ? (
        <p className="border-t border-border py-6 text-center text-label font-normal text-muted-foreground">
          아직 댓글이 없어요. 첫 댓글을 남겨 보세요.
        </p>
      ) : (
        <ul className="border-t border-border">
          {comments.data.map((c) => (
            <li key={c.id}>
              {item(c, false)}
              {c.replies.length > 0 && (
                <ul className="mb-2 ml-4 border-l-2 border-border pl-3">{c.replies.map((r) => <li key={r.id}>{item(r, true)}</li>)}</ul>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="sticky bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] z-10 -mx-5 mt-2 border-t border-border bg-card px-5 pt-3 pb-2 md:bottom-0 md:mx-0 md:px-0">
        {replyTo && (
          <div className="flex items-center justify-between pb-1.5 text-caption text-muted-foreground">
            <span>
              <b className="text-foreground">{replyTo.author?.name}</b>님에게 답글을 남기는 중이에요
            </span>
            <button type="button" onClick={() => setReplyTo(null)} className="flex min-h-8 items-center">취소</button>
          </div>
        )}
        <div className="relative">
          <textarea
            ref={input}
            value={text}
            maxLength={COMMENT_MAX_LENGTH}
            rows={1}
            aria-label={replyTo ? '답글 입력' : '댓글 입력'}
            placeholder={replyTo ? '답글을 입력하세요' : '댓글을 입력하세요'}
            onChange={(e) => setText(e.target.value)}
            className="block max-h-32 min-h-11 w-full resize-none border border-input bg-card py-2.5 pr-12 pl-3 text-body field-sizing-content outline-none placeholder:text-muted-foreground focus-visible:border-ring"
          />
          <Button
            variant="ghost"
            size="icon"
            aria-label={replyTo ? '답글 남기기' : '댓글 남기기'}
            disabled={!trimmed || create.isPending}
            onClick={send}
            className={cn('absolute right-0 bottom-0 size-11', trimmed ? 'text-primary' : 'text-muted-foreground')}
          >
            <SendIcon aria-hidden className="size-5" />
          </Button>
        </div>
        <p className="pt-0.5 text-right text-caption text-muted-foreground">
          {text.length}/{COMMENT_MAX_LENGTH}
        </p>
      </div>

      <Dialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{confirm?.kind === 'hide' ? '이 댓글을 가릴까요?' : '이 댓글을 지울까요?'}</DialogTitle>
            <DialogDescription>
              {confirm?.kind === 'hide'
                ? '다른 단원에게는 "운영진에 의해 가려진 댓글입니다."로 보여요. 언제든 해제할 수 있어요.'
                : '지운 댓글은 되돌릴 수 없어요. 답글이 달린 댓글은 "작성자가 삭제한 댓글이에요"로 남고, 답글은 그대로 보여요.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row gap-2">
            <Button variant="outline" className="h-11 flex-1" onClick={() => setConfirm(null)}>취소</Button>
            <Button
              variant={confirm?.kind === 'hide' ? 'default' : 'destructive'}
              className="h-11 flex-1"
              disabled={remove.isPending || hide.isPending}
              onClick={runConfirm}
            >
              {confirm?.kind === 'hide' ? '가리기' : '지우기'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

/** 좋아요, 싫어요, 답글 버튼. 누르기 쉽게 보이는 크기보다 눌리는 영역을 넓혔다. */
const ACTION =
  'relative inline-flex h-8 items-center gap-1.5 bg-secondary px-2.5 text-caption font-semibold text-foreground outline-none after:absolute after:-inset-y-1.5 after:inset-x-0 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50'

function CommentItem({
  comment: c,
  isReply,
  onVote,
  onReply,
  onDelete,
  onHide,
  onUnhide,
}: {
  comment: PostCommentDto
  isReply: boolean
  onVote: (vote: 'LIKE' | 'DISLIKE' | null) => void
  onReply: () => void
  onDelete: () => void
  onHide: () => void
  onUnhide: () => void
}) {
  const author = c.author
  const indent = isReply ? 'pl-9' : 'pl-10'
  return (
    <div className={cn('flex flex-col gap-2 py-3', !isReply && 'border-b border-border')}>
      <div className="flex items-center gap-2.5">
        <MemberAvatar name={author?.name ?? '?'} url={author?.avatarUrl} size={isReply ? 'sm' : 'md'} viewable />
        <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
          <span className="min-w-0 text-label">
            {author ? (
              <>
                <b className="font-bold">{author.name}</b>
                {author.partLabel && <span className="font-normal text-muted-foreground"> · {author.partLabel}</span>}
              </>
            ) : (
              <span className="font-normal text-muted-foreground">알 수 없음</span>
            )}
          </span>
          {c.status !== 'DELETED' && <span className="shrink-0 text-caption text-muted-foreground">{postDateTime(c.createdAt)}</span>}
        </div>
      </div>

      <div className={cn('flex flex-col gap-2', indent)}>
        {c.status === 'VISIBLE' && <p className="text-body font-normal whitespace-pre-wrap break-words">{c.body}</p>}
        {c.status === 'HIDDEN' && (
          <p className="bg-secondary px-3 py-2.5 text-label font-normal text-muted-foreground">운영진에 의해 가려진 댓글입니다.</p>
        )}
        {c.status === 'DELETED' && <p className="text-label font-normal text-muted-foreground">작성자가 삭제한 댓글이에요.</p>}

        {c.status !== 'DELETED' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {c.status === 'VISIBLE' && (
              <>
                <button type="button" aria-pressed={c.myVote === 'LIKE'} aria-label={`좋아요 ${c.likes}`} className={cn(ACTION, c.myVote === 'LIKE' && 'text-primary')} onClick={() => onVote(c.myVote === 'LIKE' ? null : 'LIKE')}>
                  <ThumbsUpIcon aria-hidden className="size-4" />
                  {c.likes}
                </button>
                <button type="button" aria-pressed={c.myVote === 'DISLIKE'} aria-label={`싫어요 ${c.dislikes}`} className={cn(ACTION, c.myVote === 'DISLIKE' && 'text-primary')} onClick={() => onVote(c.myVote === 'DISLIKE' ? null : 'DISLIKE')}>
                  <ThumbsDownIcon aria-hidden className="size-4" />
                  {c.dislikes}
                </button>
                {!isReply && (
                  <button type="button" className={ACTION} onClick={onReply}>
                    <MessageCirclePlusIcon aria-hidden className="size-4" />
                    {c.replies.length > 0 ? `답글 ${c.replies.length}` : '답글'}
                  </button>
                )}
              </>
            )}
            <span className="flex-1" />
            {c.canDelete && (
              <button type="button" className="relative flex h-8 items-center px-1 text-caption text-muted-foreground after:absolute after:-inset-y-1.5 after:inset-x-0" onClick={onDelete}>
                삭제
              </button>
            )}
            {c.canHide && !c.canDelete && c.status === 'VISIBLE' && (
              <button type="button" className="relative flex h-8 items-center px-1 text-caption text-muted-foreground after:absolute after:-inset-y-1.5 after:inset-x-0" onClick={onHide}>
                가리기
              </button>
            )}
            {c.canHide && c.status === 'HIDDEN' && (
              <button type="button" className="relative flex h-8 items-center px-1 text-caption text-muted-foreground after:absolute after:-inset-y-1.5 after:inset-x-0" onClick={onUnhide}>
                가리기 해제
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
