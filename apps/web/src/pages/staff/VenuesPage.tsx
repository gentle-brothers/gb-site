import { useSearchParams } from 'react-router'
import type { VenueSummary } from '@gentle-brothers/shared'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import { useUpdateVenue, useVenues } from '@/features/venues/hooks'
import { VenueForm } from '@/features/venues/VenueForm'
import { cn } from '@/lib/utils'

function VenueItem({
  venue,
  selected,
  onSelect,
}: {
  venue: VenueSummary
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      aria-current={selected ? 'true' : undefined}
      onClick={onSelect}
      className={cn(
        'flex min-h-11 w-full flex-col gap-1 border bg-card px-4 py-3.5 text-left',
        selected ? 'border-highlight shadow-[inset_3px_0_0_var(--highlight)]' : 'border-border',
        !venue.isActive && 'opacity-75',
      )}
    >
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-body font-bold">{venue.name}</span>
        <span
          className={cn(
            'border px-1.5 text-caption font-bold',
            !venue.isActive
              ? 'border-input text-muted-foreground'
              : venue.isOneOff
                ? 'border-highlight text-highlight-text'
                : 'border-status-present text-status-present',
          )}
        >
          {!venue.isActive ? '사용 중지' : venue.isOneOff ? '일회성' : '사용 중'}
        </span>
      </span>
      <span className="text-label font-normal text-muted-foreground">{venue.address}</span>
      <span className="text-caption font-normal text-muted-foreground">
        반경 {venue.radiusM}m · 일정 {venue.eventCount}개
        {venue.isOneOff && venue.lastEventTitle && ` · ${venue.lastEventTitle}`}
      </span>
    </button>
  )
}

/**
 * 장소 관리 (ST-03). `?venue=new` 또는 `?venue=<id>`로 열린 장소를 URL에 둔다.
 * 모바일은 목록과 폼이 번갈아 나오고, PC는 왼쪽 목록 옆에 폼이 열린다.
 */
export function VenuesPage() {
  const venues = useVenues()
  const [params, setParams] = useSearchParams()
  const open = params.get('venue')
  const selected = open && open !== 'new' ? venues.data?.find((v) => v.id === open) : undefined
  const showForm = open === 'new' || Boolean(selected)
  const openVenue = (value: string | null) => setParams(value ? { venue: value } : {})

  const update = useUpdateVenue()
  const all = venues.data ?? []
  const items = all.filter((v) => !v.isOneOff)
  const oneOffs = all.filter((v) => v.isOneOff)
  const activeCount = items.filter((v) => v.isActive).length
  const keep = (venue: VenueSummary) =>
    update.mutate(
      { id: venue.id, isOneOff: false },
      {
        onSuccess: () => toast.add({ title: '장소 목록에 올렸어요' }),
        onError: () => toast.add({ title: '올리지 못했어요. 다시 눌러 주세요.', priority: 'high' }),
      },
    )

  return (
    <div className="mx-auto w-full max-w-5xl">
      <PageHeader
        title="장소 관리"
        description="연습과 공연 장소를 등록해요."
        action={
          <Button onClick={() => openVenue('new')} className="w-full md:w-auto">
            장소 추가하기
          </Button>
        }
      />
      <div className="px-5 pb-10 md:px-0">
        {venues.isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
        {venues.isError && (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="text-label text-destructive">장소를 불러오지 못했어요.</p>
            <Button variant="outline" onClick={() => void venues.refetch()}>다시 불러오기</Button>
          </div>
        )}
        {venues.data && (
          <div className="grid items-start gap-5 md:grid-cols-[5fr_7fr]">
            <div className={cn('flex flex-col gap-3', showForm && 'hidden md:flex')}>
              <p className="text-label font-normal text-muted-foreground">
                전체 {items.length}곳 · 사용 중 {activeCount}곳
              </p>
              {items.length === 0 && (
                <p className="border border-border bg-card p-4 text-label font-normal text-muted-foreground">
                  아직 등록한 장소가 없어요. 장소 추가하기를 눌러 첫 장소를 등록해 보세요.
                </p>
              )}
              {items.map((venue) => (
                <VenueItem
                  key={venue.id}
                  venue={venue}
                  selected={venue.id === open}
                  onSelect={() => openVenue(venue.id)}
                />
              ))}
              {oneOffs.length > 0 && (
                <p className="pt-2 text-label font-normal text-muted-foreground">
                  일회성 {oneOffs.length}곳 · 일정 선택에는 나오지 않아요
                </p>
              )}
              {oneOffs.map((venue) => (
                <div key={venue.id} className="flex flex-col">
                  <VenueItem venue={venue} selected={venue.id === open} onSelect={() => openVenue(venue.id)} />
                  <Button variant="outline" disabled={update.isPending} onClick={() => keep(venue)}>
                    목록에 올리기
                  </Button>
                </div>
              ))}
            </div>

            <div className={cn(!showForm && 'hidden md:block')}>
              {showForm ? (
                <div className="flex flex-col gap-4">
                  <Button variant="ghost" className="self-start md:hidden" onClick={() => openVenue(null)}>
                    ← 목록으로
                  </Button>
                  <h2 className="hidden text-body font-bold md:block">
                    {selected ? '장소 수정' : '장소 추가'}
                  </h2>
                  <VenueForm
                    key={selected?.id ?? 'new'}
                    venue={selected ?? null}
                    onSaved={(saved) => openVenue(saved.id)}
                  />
                </div>
              ) : (
                <p className="border border-border bg-card p-4 text-label font-normal text-muted-foreground">
                  왼쪽에서 장소를 고르거나 장소 추가하기를 눌러 주세요.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
