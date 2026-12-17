import { useState } from 'react'
import type { PromotionItem } from '@gentle-brothers/shared'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'
import { formatDay, toKstParts } from '@/features/events/labels'
import { useDecidePromotion, usePromotions } from '@/features/promotions/hooks'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'

const shortDate = (date: string) => date.split('-').map(Number).join('.')

/** 정단원 전환 (ST-08) */
export function PromotionsPage() {
  const { data, error, isPending, refetch } = usePromotions()
  const decide = useDecidePromotion()
  const [approving, setApproving] = useState<PromotionItem | null>(null)

  const send = (item: PromotionItem, action: 'approve' | 'defer') =>
    decide.mutate(
      { id: item.id, action },
      {
        onSuccess: () =>
          toast.add({ title: action === 'approve' ? `${item.name} 단원을 정단원으로 바꿨어요` : '보류했어요' }),
        onError: (failed) => {
          const why = failed instanceof ApiError && failed.status < 500 ? failed.message : null
          toast.add({ title: why ?? '처리하지 못했어요. 다시 눌러 주세요.', priority: 'high' })
        },
        onSettled: () => setApproving(null),
      },
    )

  const card = (item: PromotionItem) => (
    <li key={item.id} className="flex flex-col gap-2.5 border border-border bg-card p-3.5">
      <div>
        <p className="text-body font-bold">
          {item.name} <span className="text-caption font-normal text-muted-foreground">{item.partName}</span>
        </p>
        <p className="text-caption text-muted-foreground">
          연습 {item.dates.length}회 출석
          {item.deferredAt && ` · ${formatDay(toKstParts(item.deferredAt).date)} 보류`}
        </p>
      </div>
      <ul aria-label="출석일" className="flex flex-wrap gap-1.5">
        {item.dates.map((d, i) => (
          <li
            key={`${d.date}-${i}`}
            className={cn('border border-border px-2 text-caption whitespace-nowrap', d.legacy && 'text-muted-foreground')}
          >
            {shortDate(d.date)}
            {d.legacy && ' · 앱 도입 전'}
          </li>
        ))}
      </ul>
      <div className={cn('grid gap-2', !item.deferredAt && 'grid-cols-2')}>
        {!item.deferredAt && (
          <Button variant="outline" className="h-12" disabled={decide.isPending} onClick={() => send(item, 'defer')}>
            보류하기
          </Button>
        )}
        <Button
          variant={item.deferredAt ? 'outline' : 'default'}
          className="h-12"
          disabled={decide.isPending}
          onClick={() => setApproving(item)}
        >
          정단원으로 변경하기
        </Button>
      </div>
    </li>
  )

  const group = (title: string, items: PromotionItem[]) =>
    items.length > 0 && (
      <section className="flex flex-col gap-2">
        <h2 className="text-label font-bold">
          {title} {items.length}명
        </h2>
        <ul className="flex flex-col gap-2">{items.map(card)}</ul>
      </section>
    )

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-3 px-5 pt-4 pb-10">
      <Button variant="ghost" className="self-start" nativeButton={false} render={<Link to="/staff" />}>
        ← 관리로
      </Button>
      <header>
        <h1 className="text-title">정단원 전환</h1>
        {data && (
          <p className="text-caption text-muted-foreground">신입 중 연습에 {data.required}회 출석한 단원이에요.</p>
        )}
      </header>
      {isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
      {error && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="text-label text-destructive">불러오지 못했어요.</p>
          <Button variant="outline" onClick={() => refetch()}>
            다시 불러오기
          </Button>
        </div>
      )}
      {data && data.suggested.length + data.deferred.length === 0 && (
        <p className="border border-border bg-card px-4 py-7 text-center text-label font-normal text-muted-foreground">
          지금은 제안할 단원이 없어요
        </p>
      )}
      {data && group('제안', data.suggested)}
      {data && group('보류', data.deferred)}

      <Dialog open={approving !== null} onOpenChange={(open) => !open && setApproving(null)}>
        <DialogContent
          showCloseButton={false}
          className="max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:max-w-full max-md:translate-x-0 max-md:translate-y-0"
        >
          <DialogTitle>{approving?.name} 단원을 정단원으로 바꿀까요?</DialogTitle>
          <DialogDescription>바꾸면 악보와 모든 일정을 쓸 수 있어요.</DialogDescription>
          <Button className="h-12" disabled={decide.isPending} onClick={() => approving && send(approving, 'approve')}>
            정단원으로 변경하기
          </Button>
          <DialogClose render={<Button variant="outline" />}>닫기</DialogClose>
        </DialogContent>
      </Dialog>
    </div>
  )
}
