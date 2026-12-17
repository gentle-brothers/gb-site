import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Plus, Search } from 'lucide-react'
import {
  MEMBER_TYPE_LABEL,
  POSITION_LABEL,
  type MemberListItem,
} from '@gentle-brothers/shared'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { MemberDetailView } from '@/features/members/MemberDetailView'
import { MemberEditForm } from '@/features/members/MemberEditForm'
import { useMember, useMembers } from '@/features/members/hooks'
import { joinedLabel, memberTags } from '@/features/members/labels'
import { useParts } from '@/features/parts/hooks'
import { groupParts } from '@/features/registration/PartChips'
import { cn } from '@/lib/utils'

const ALL = 'ALL'
const STATUS_ITEMS: Record<string, string> = {
  [ALL]: '활동 · 휴단',
  ACTIVE: '활동',
  ON_LEAVE: '휴단',
  LEFT: '탈단',
  PENDING: '승인 대기',
}
const TYPE_ITEMS: Record<string, string> = { [ALL]: '신분 전체', ...MEMBER_TYPE_LABEL }

const positionText = (m: MemberListItem) =>
  m.isPartLeader ? '파트장' : POSITION_LABEL[m.position]

/** 화면 폭 조건이 맞는지. 맞을 때만 크기 조절 패널을 쓴다. */
function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const update = () => setMatches(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [query])
  return matches
}

/**
 * 단원 목록과 상세 (ST-02).
 * 모바일은 목록과 상세가 따로, PC(md 이상)는 표와 상세를 나란히 놓는다.
 * 검색어와 필터는 주소에 넣어서 상세를 열고 닫아도 유지된다.
 */
export function MembersPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const partsQuery = useParts()
  const wide = useMediaQuery('(min-width: 768px)')

  const q = params.get('q') ?? ''
  const partId = params.get('part') ?? ''
  const memberType = params.get('type') ?? ''
  const status = params.get('status') ?? ''
  const editing = params.get('edit') === '1'

  // 입력은 바로 보이고, 서버 검색은 잠깐 멈췄을 때만 보낸다.
  const [search, setSearch] = useState(q)
  useEffect(() => {
    if (search === q) return
    const timer = setTimeout(() => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          if (search.trim()) next.set('q', search.trim())
          else next.delete('q')
          return next
        },
        { replace: true },
      )
    }, 250)
    return () => clearTimeout(timer)
  }, [search, q, setParams])

  const setFilter = (key: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value && value !== ALL) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )

  const list = useMembers({ q, partId, memberType, status })
  const detail = useMember(id)
  const counts = list.data?.counts
  const items = list.data?.items ?? []

  const listQuery = (() => {
    const next = new URLSearchParams(params)
    next.delete('edit')
    const text = next.toString()
    return text ? `?${text}` : ''
  })()
  const openUrl = (memberId: string) => `/staff/members/${memberId}${listQuery}`
  const closeEdit = () =>
    setParams((current) => {
      const next = new URLSearchParams(current)
      next.delete('edit')
      return next
    })

  const partItems: Record<string, string> = {
    [ALL]: '파트 전체',
    ...Object.fromEntries((partsQuery.data ?? []).map((p) => [p.id, p.name])),
  }

  const listPane = (
      <section
        aria-label="단원 목록"
        className={cn('min-w-0', wide ? 'pr-4' : id ? 'hidden' : 'block')}
      >
        <PageHeader
          title="단원 목록"
          description={
            counts
              ? `${counts.active + counts.onLeave + counts.left + counts.pending}명 · 활동 ${counts.active} · 휴단 ${counts.onLeave} · 승인 대기 ${counts.pending}`
              : undefined
          }
          action={
            <Button render={<Link to="/staff/members/new" />} nativeButton={false}>
              <Plus aria-hidden /> 단원 등록하기
            </Button>
          }
        />

        <div className="flex flex-col gap-2 px-5 pb-3 md:px-0">
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="이름 검색"
              placeholder="이름 검색 (초성도 돼요: ㅎㄱㄷ)"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Select value={partId || ALL} items={partItems} onValueChange={(v) => setFilter('part', v ?? '')}>
              <SelectTrigger aria-label="파트" className="w-auto min-w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>파트 전체</SelectItem>
                {groupParts(partsQuery.data ?? []).map((group) => (
                  <SelectGroup key={group.key}>
                    <SelectLabel>{group.label}</SelectLabel>
                    {group.parts.map((part) => (
                      <SelectItem key={part.id} value={part.id}>{part.name}</SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
            <Select value={memberType || ALL} items={TYPE_ITEMS} onValueChange={(v) => setFilter('type', v ?? '')}>
              <SelectTrigger aria-label="신분" className="w-auto min-w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(TYPE_ITEMS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={status || ALL} items={STATUS_ITEMS} onValueChange={(v) => setFilter('status', v ?? '')}>
              <SelectTrigger aria-label="상태" className="w-auto min-w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(STATUS_ITEMS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {list.isPending && <p className="px-5 py-4 text-label text-muted-foreground md:px-0">불러오는 중이에요</p>}
        {list.isError && (
          <div className="flex flex-col items-start gap-3 px-5 py-4 md:px-0">
            <p role="alert" className="text-label text-destructive">목록을 불러오지 못했어요.</p>
            <Button variant="outline" onClick={() => void list.refetch()}>다시 불러오기</Button>
          </div>
        )}
        {list.data && items.length === 0 && (
          <p className="px-5 py-8 text-label font-normal text-muted-foreground md:px-0">
            {q || partId || memberType || status ? '조건에 맞는 단원이 없어요.' : '등록된 단원이 없어요.'}
          </p>
        )}

        {/* 모바일: 목록 */}
        <ul aria-label="단원 목록" className="border-t border-border bg-card md:hidden">
          {items.map((m) => (
            <li key={m.id} className="border-b border-border">
              <Link
                to={openUrl(m.id)}
                className="flex min-h-18 flex-col justify-center gap-0.5 px-5 py-3 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
              >
                <span className="flex items-center gap-2">
                  <span className="truncate text-body font-bold">{m.name}</span>
                  {memberTags(m).map((tag) => (
                    <span key={tag} className="shrink-0 border border-border px-1.5 py-0.5 text-caption text-muted-foreground">{tag}</span>
                  ))}
                </span>
                <span className="truncate text-caption text-muted-foreground">
                  {[m.partName, `${positionText(m)} · ${joinedLabel(m)}`].filter(Boolean).join(' · ')}
                </span>
              </Link>
            </li>
          ))}
        </ul>

        {/* PC: 표. 이름은 줄바꿈하지 않고 좁아지면 가로로 스크롤한다. */}
        {items.length > 0 && (
          <div className="hidden border border-border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="whitespace-nowrap">이름</TableHead>
                  <TableHead className="whitespace-nowrap">파트</TableHead>
                  <TableHead className="whitespace-nowrap">직책</TableHead>
                  <TableHead className="whitespace-nowrap">입단</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((m) => (
                  <TableRow
                    key={m.id}
                    data-state={m.id === id ? 'selected' : undefined}
                    className="cursor-pointer"
                    onClick={() => navigate(openUrl(m.id))}
                  >
                    <TableCell className="whitespace-nowrap font-bold">
                      <Link
                        to={openUrl(m.id)}
                        className="outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                        onClick={(event) => event.stopPropagation()}
                      >
                        {m.name}
                      </Link>
                      {memberTags(m).map((tag) => (
                        <span key={tag} className="ml-2 border border-border px-1.5 py-0.5 text-caption font-normal text-muted-foreground">{tag}</span>
                      ))}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{m.partName ?? '-'}</TableCell>
                    <TableCell className="whitespace-nowrap">{positionText(m)}</TableCell>
                    <TableCell className="whitespace-nowrap">{m.joinedYear ?? '-'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
  )

  const detailPane = (
      <section
        aria-label="단원 상세"
        className={cn('min-w-0', wide ? 'pl-4' : id ? 'block' : 'hidden')}
      >
        {!id && (
          <p className="hidden px-5 py-8 text-label font-normal text-muted-foreground md:block md:px-0">
            목록에서 단원을 고르면 여기에 보여요.
          </p>
        )}
        {id && (
          <div className="px-5 pb-10 md:px-0 md:pt-8">
            <div className="mb-3 md:hidden">
              <Button variant="ghost" render={<Link to={`/staff/members${listQuery}`} />} nativeButton={false}>
                목록으로 돌아가기
              </Button>
            </div>
            {detail.isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
            {detail.isError && (
              <div className="flex flex-col items-start gap-3">
                <p role="alert" className="text-label text-destructive">단원을 불러오지 못했어요.</p>
                <Button variant="outline" onClick={() => void detail.refetch()}>다시 불러오기</Button>
              </div>
            )}
            {detail.data &&
              (editing ? (
                <MemberEditForm
                  key={detail.data.id}
                  member={detail.data}
                  onCancel={closeEdit}
                  onSaved={closeEdit}
                />
              ) : (
                <MemberDetailView
                  key={detail.data.id}
                  member={detail.data}
                  onEdit={() => setFilter('edit', '1')}
                />
              ))}
          </div>
        )}
      </section>
  )

  // PC는 목록과 상세를 나란히 두고 사이의 선을 끌어 비율을 바꾼다. 상세 기본 너비는 480px이다.
  if (wide) {
    return (
      <ResizablePanelGroup orientation="horizontal" className="!h-auto">
        <ResizablePanel id="list" minSize={360}>
          {listPane}
        </ResizablePanel>
        <ResizableHandle withHandle aria-label="목록과 상세 너비 조절" />
        <ResizablePanel
          id="detail"
          defaultSize={480}
          minSize={360}
          maxSize="65%"
          groupResizeBehavior="preserve-pixel-size"
        >
          {detailPane}
        </ResizablePanel>
      </ResizablePanelGroup>
    )
  }
  return (
    <>
      {listPane}
      {detailPane}
    </>
  )
}
