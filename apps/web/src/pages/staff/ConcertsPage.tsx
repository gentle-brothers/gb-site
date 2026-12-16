import { useSearchParams } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { ConcertInfoForm } from '@/features/concerts/ConcertInfoForm'
import { useConcerts } from '@/features/concerts/hooks'
import { PieceList } from '@/features/concerts/PieceList'
import { cn } from '@/lib/utils'

const dateText = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return `${y}년 ${m}월 ${d}일`
}

/**
 * 공연 곡 관리 (ST-13). `?concert=new` 또는 `?concert=<id>`로 열린 공연을 URL에 둔다.
 * 모바일은 목록과 상세가 번갈아 나오고, PC는 왼쪽 목록 옆에 상세가 열린다.
 */
export function ConcertsPage() {
  const concerts = useConcerts()
  const [params, setParams] = useSearchParams()
  const open = params.get('concert')
  const selected = open && open !== 'new' ? concerts.data?.find((c) => c.id === open) : undefined
  const showDetail = open === 'new' || Boolean(selected)
  const openConcert = (value: string | null) => setParams(value ? { concert: value } : {})

  return (
    <div className="mx-auto w-full max-w-5xl">
      <PageHeader
        title="공연 곡 관리"
        description="연습에서 고를 공연 곡을 등록해요."
        action={
          <Button onClick={() => openConcert('new')} className="w-full md:w-auto">
            공연 추가하기
          </Button>
        }
      />
      <div className="px-5 pb-10 md:px-0">
        {concerts.isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
        {concerts.isError && (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="text-label text-destructive">공연을 불러오지 못했어요.</p>
            <Button variant="outline" onClick={() => void concerts.refetch()}>다시 불러오기</Button>
          </div>
        )}
        {concerts.data && (
          <div className="grid items-start gap-5 md:grid-cols-[5fr_7fr]">
            <ul className={cn('flex flex-col gap-3', showDetail && 'hidden md:flex')}>
              {concerts.data.length === 0 && (
                <li className="border border-border bg-card p-4 text-label font-normal text-muted-foreground">
                  아직 등록한 공연이 없어요. 공연 추가하기를 눌러 주세요.
                </li>
              )}
              {concerts.data.map((concert) => (
                <li key={concert.id}>
                  <button
                    type="button"
                    aria-current={concert.id === open ? 'true' : undefined}
                    onClick={() => openConcert(concert.id)}
                    className={cn(
                      'flex min-h-11 w-full flex-col gap-1 border bg-card px-4 py-3.5 text-left',
                      concert.id === open
                        ? 'border-highlight shadow-[inset_3px_0_0_var(--highlight)]'
                        : 'border-border',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 text-body font-bold">{concert.name}</span>
                      {concert.isCurrent && (
                        <span className="border border-status-present px-1.5 text-caption font-bold text-status-present">
                          준비 중
                        </span>
                      )}
                    </span>
                    <span className="text-caption text-muted-foreground">
                      {dateText(concert.date)} · {concert.pieces.length}곡
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            <div className={cn(!showDetail && 'hidden md:block')}>
              {showDetail ? (
                <div className="flex flex-col gap-4">
                  <Button variant="ghost" className="self-start md:hidden" onClick={() => openConcert(null)}>
                    ← 목록으로
                  </Button>
                  <ConcertInfoForm
                    key={selected?.id ?? 'new'}
                    concert={selected ?? null}
                    onSaved={(saved) => openConcert(saved.id)}
                  />
                  {selected && <PieceList key={`pieces-${selected.id}`} concert={selected} />}
                </div>
              ) : (
                <p className="border border-border bg-card p-4 text-label font-normal text-muted-foreground">
                  왼쪽에서 공연을 고르거나 공연 추가하기를 눌러 주세요.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
