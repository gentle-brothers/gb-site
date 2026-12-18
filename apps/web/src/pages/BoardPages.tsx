import { useState } from 'react'
import { Link, NavLink, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import type { PostKind } from '@gentle-brothers/shared'
import { BellIcon, ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { isNewMember, isStaffRole } from '@/app/navItems'
import { useMe } from '@/features/auth/hooks'
import { PostDetailView } from '@/features/posts/PostDetailView'
import { PostForm } from '@/features/posts/PostForm'
import { usePost, usePosts, useUnreadNoticeCount } from '@/features/posts/hooks'
import { PreferenceSwitches } from '@/features/notifications/PreferenceSwitches'
import { PostReaders } from '@/features/posts/PostReaders'
import { PostList } from '@/features/posts/PostList'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { cn } from '@/lib/utils'

/** 게시판 위쪽 탭: 악보 | 공지·소식. 신입은 악보를 쓸 수 없어 탭 없이 공지·소식만 본다. */
function BoardTabs() {
  const { data: me } = useMe()
  const unread = useUnreadNoticeCount()
  if (isNewMember(me)) return null
  const tab = (to: string, label: string, count = 0) => (
    <NavLink
      to={to}
      className="flex h-12 items-center justify-center border-b-[3px] border-transparent text-body font-medium text-muted-foreground aria-[current=page]:border-primary aria-[current=page]:font-extrabold aria-[current=page]:text-foreground"
    >
      {label}
      {count > 0 && (
        <span aria-label={`안 읽은 공지 ${count}개`} className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center bg-destructive px-1.5 text-caption font-extrabold text-background">
          {count}
        </span>
      )}
    </NavLink>
  )
  return (
    <nav aria-label="게시판 구분" className="grid grid-cols-2 border-b border-border bg-card">
      {tab('/board/scores', '악보')}
      {tab('/board/posts', '공지·소식', unread)}
    </nav>
  )
}

export const BoardIndex = () => <Navigate to="/board/posts" replace />

export function BoardScoresPage() {
  return (
    <>
      <PageHeader title="게시판" />
      <BoardTabs />
      <p className="px-5 py-10 text-center text-label font-normal text-muted-foreground">악보는 준비 중이에요.</p>
    </>
  )
}

/** 게시판 알림 설정. 평소에는 접어 두고 누르면 펼친다(내 정보의 설정과 같은 값). */
function BoardAlerts() {
  const [open, setOpen] = useState(false)
  return (
    <div className="border-b border-border bg-card px-5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between text-label text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="flex items-center gap-1.5">
          <BellIcon aria-hidden className="size-4" />
          알림 설정
        </span>
        {open ? <ChevronUpIcon aria-hidden className="size-4" /> : <ChevronDownIcon aria-hidden className="size-4" />}
      </button>
      {open && (
        <div className="pb-2">
          <PreferenceSwitches idPrefix="board" describe={false} />
        </div>
      )}
    </div>
  )
}

const FILTERS: { value: 'ALL' | PostKind; label: string }[] = [
  { value: 'ALL', label: '전체' },
  { value: 'NOTICE', label: '공지' },
  { value: 'NEWS', label: '소식' },
]

/**
 * 공지·소식 목록(BD-01)과 글 보기(PO-03).
 * 운영진이 PC에서 보면 목록과 글을 나란히 두고 사이의 선을 끌어 너비를 바꾼다. 그 밖은 한 번에 하나만 보인다.
 */
export function PostsPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: me } = useMe()
  const [params, setParams] = useSearchParams()
  const staff = isStaffRole(me?.role)
  const split = useMediaQuery('(min-width: 768px)')
  const kindParam = params.get('kind')
  const kind: 'ALL' | PostKind = kindParam === 'NOTICE' || kindParam === 'NEWS' ? kindParam : 'ALL'

  const list = usePosts(kind === 'ALL' ? undefined : kind)
  const detail = usePost(id)
  const items = list.data?.pages.flatMap((page) => page.items) ?? []

  const listPane = (
    <section aria-label="글 목록" className={cn('min-w-0', !split && id && 'hidden')}>
      <ToggleGroup
        variant="outline"
        spacing={2}
        aria-label="종류"
        className="px-5 py-3"
        value={[kind]}
        onValueChange={(next) => {
          const value = next[0]
          if (!value) return
          setParams(value === 'ALL' ? {} : { kind: value }, { replace: true })
        }}
      >
        {FILTERS.map((f) => (
          <ToggleGroupItem key={f.value} value={f.value}>{f.label}</ToggleGroupItem>
        ))}
      </ToggleGroup>
      {list.isPending && <p className="px-5 text-label text-muted-foreground">불러오는 중이에요.</p>}
      {list.isError && (
        <div className="flex flex-col items-start gap-3 px-5">
          <p role="alert" className="text-label text-destructive">글을 불러오지 못했어요.</p>
          <Button variant="outline" onClick={() => void list.refetch()}>다시 불러오기</Button>
        </div>
      )}
      {list.data && (
        <PostList
          items={items}
          selectedId={id}
          hasMore={!!list.hasNextPage}
          loadingMore={list.isFetchingNextPage}
          onMore={() => void list.fetchNextPage()}
        />
      )}
    </section>
  )

  const backToList = () => navigate({ pathname: '/board/posts', search: params.toString() })

  const detailPane = (
    <section aria-label="글 보기" className={cn('min-w-0', !id ? 'hidden' : split ? 'p-6' : 'block px-5 pb-6')}>
      {id && !split && (
        <Link to={{ pathname: '/board/posts', search: params.toString() }} className="-ml-2 flex min-h-11 items-center px-2 text-label">
          ← 공지·소식
        </Link>
      )}
      {id && split && (
        <div className="mb-2 flex justify-end">
          <Button variant="ghost" size="sm" onClick={backToList}>닫기</Button>
        </div>
      )}
      {id && detail.isPending && <p className="text-label text-muted-foreground">불러오는 중이에요.</p>}
      {id && detail.isError && (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-label text-destructive">글을 찾을 수 없어요. 지워졌거나 볼 수 없는 글이에요.</p>
          <Button variant="outline" onClick={backToList}>목록으로</Button>
        </div>
      )}
      {id && detail.data && <PostDetailView key={detail.data.id} post={detail.data} onDeleted={backToList} inlineReaders={split} />}
    </section>
  )

  return (
    <>
      <PageHeader
        title="게시판"
        action={
          <Button render={<Link to="/board/posts/new" />} size="lg" className="md:h-10">
            {staff ? '글쓰기' : '소식 쓰기'}
          </Button>
        }
      />
      <BoardTabs />
      <BoardAlerts />
      {split && id ? (
        <ResizablePanelGroup orientation="horizontal" className="!h-auto border-b border-border">
          <ResizablePanel id="posts-list" defaultSize={420} minSize={340} groupResizeBehavior="preserve-pixel-size">
            {listPane}
          </ResizablePanel>
          <ResizableHandle withHandle aria-label="목록과 글 너비 조절" />
          <ResizablePanel id="posts-detail" minSize={420}>
            {detailPane}
          </ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        // PC에서도 글을 고르기 전에는 목록만 넓게 보여 준다.
        <>
          {listPane}
          {detailPane}
        </>
      )}
    </>
  )
}

/** 공지 읽은 사람(PO-05). 휴대폰에서 글 보기의 "읽은 사람 보기"로 온다. */
export function PostReadsPage() {
  const { id } = useParams()
  const detail = usePost(id)
  return (
    <>
      <PageHeader title="읽은 사람" description={detail.data?.title} />
      <div className="flex flex-col gap-3 px-5 pb-6">
        <Link to={`/board/posts/${id}`} className="-ml-2 flex min-h-11 items-center px-2 text-label">← 공지로</Link>
        {id && <PostReaders postId={id} />}
      </div>
    </>
  )
}

/** 글쓰기(PO-02)와 고치기(PO-04) */
export function PostFormPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const detail = usePost(id)
  const done = (postId: string) => navigate(`/board/posts/${postId}`, { replace: true })
  const cancel = () => navigate(id ? `/board/posts/${id}` : '/board/posts')

  return (
    <>
      <PageHeader title={id ? '글 고치기' : '글쓰기'} />
      {id && detail.isPending && <p className="px-5 text-label text-muted-foreground">불러오는 중이에요.</p>}
      {id && detail.isError && <p role="alert" className="px-5 text-label text-destructive">글을 불러오지 못했어요.</p>}
      {id && detail.data && !detail.data.canEdit && (
        <p role="alert" className="px-5 text-label text-destructive">이 글은 고칠 수 없어요.</p>
      )}
      {id && detail.data?.canEdit && (
        <PostForm key={detail.data.id} post={detail.data} onSaved={(p) => done(p.id)} onCancel={cancel} />
      )}
      {!id && <PostForm onSaved={(p) => done(p.id)} onCancel={cancel} />}
    </>
  )
}
