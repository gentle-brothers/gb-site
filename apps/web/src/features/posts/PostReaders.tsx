import type { PostReaderDto } from '@gentle-brothers/shared'
import { MemberAvatar } from '@/components/MemberAvatar'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { postDate } from './format'
import { usePostReads } from './hooks'

function Row({ person, read }: { person: PostReaderDto; read: boolean }) {
  return (
    <li className="flex min-h-9 items-center justify-between gap-3 border-b border-border py-1.5 last:border-b-0">
      <span className="flex min-w-0 items-center gap-2 text-label">
        <MemberAvatar name={person.name} url={person.avatarUrl} size="sm" viewable />
        <span className="min-w-0">
          <b className="font-bold">{person.name}</b>
          {person.partName && <span className="font-normal text-muted-foreground"> · {person.partName}</span>}
        </span>
      </span>
      <span className="shrink-0 text-caption text-muted-foreground">
        {read && person.readAt ? `${postDate(person.readAt)} 읽음` : '안 읽음'}
      </span>
    </li>
  )
}

/**
 * 공지 읽은 사람 명단(PO-05). 읽은 사람은 누구에게나 보이고, 안 읽은 사람 탭은 쓴 사람과 운영진에게만 나온다.
 * 흰 카드 안에 촘촘한 줄로 보여 준다.
 */
export function PostReaders({ postId, maxHeight }: { postId: string; maxHeight?: boolean }) {
  const reads = usePostReads(postId)
  if (reads.isPending) return <p className="text-label text-muted-foreground">불러오는 중이에요.</p>
  if (reads.isError || !reads.data) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="text-label text-destructive">읽은 사람을 불러오지 못했어요.</p>
        <Button variant="outline" onClick={() => void reads.refetch()}>다시 불러오기</Button>
      </div>
    )
  }
  const { reads: read, unread, targetCount, readCount } = reads.data
  const list = (people: PostReaderDto[], isRead: boolean) =>
    people.length === 0 ? (
      <p className="py-4 text-center text-label font-normal text-muted-foreground">
        {isRead ? '아직 읽은 사람이 없어요.' : '모두 읽었어요.'}
      </p>
    ) : (
      <ul className={maxHeight ? 'max-h-96 overflow-y-auto' : undefined}>
        {people.map((p) => <Row key={p.id} person={p} read={isRead} />)}
      </ul>
    )
  return (
    <div className="flex flex-col gap-3 border border-border bg-card p-4">
      <p className="text-label">
        <b className="text-body font-bold">읽음 {readCount}명</b>
        <span className="font-normal text-muted-foreground"> · 대상 {targetCount}명</span>
      </p>
      <Tabs defaultValue="read" className="gap-2">
        <TabsList variant="line">
          <TabsTrigger value="read">읽음 {readCount}</TabsTrigger>
          {unread && <TabsTrigger value="unread">안 읽음 {unread.length}</TabsTrigger>}
        </TabsList>
        <TabsContent value="read">{list(read, true)}</TabsContent>
        {unread && <TabsContent value="unread">{list(unread, false)}</TabsContent>}
      </Tabs>
      {!unread && (
        <p className="text-caption text-muted-foreground">안 읽은 사람은 쓴 사람과 운영진만 볼 수 있어요.</p>
      )}
    </div>
  )
}
