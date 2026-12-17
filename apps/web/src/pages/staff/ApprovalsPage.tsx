import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import {
  APPROVAL_TABS,
  type ApprovalListItem,
  type ApprovalTab,
} from '@gentle-brothers/shared'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { ApprovalDetailView } from '@/features/approvals/ApprovalDetailView'
import { UndoDialog } from '@/features/approvals/dialogs'
import { useApproval, useApprovals } from '@/features/approvals/hooks'
import {
  actionLabel,
  formatKst,
  providersLabel,
} from '@/features/approvals/labels'
import { cn } from '@/lib/utils'

const TAB_LABEL: Record<ApprovalTab, string> = {
  waiting: '대기',
  rejected: '반려',
  done: '처리 완료',
}

const parseTab = (value: string | null): ApprovalTab =>
  APPROVAL_TABS.find((t) => t === value) ?? 'waiting'

/**
 * 가입 승인 (ST-01).
 * 모바일은 목록 화면과 상세 화면이 따로, PC(md 이상)는 목록과 상세를 나란히 놓는다.
 */
export function ApprovalsPage() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = parseTab(params.get('tab'))
  const navigate = useNavigate()
  const list = useApprovals(tab)
  const counts = list.data?.counts

  const listUrl = `/staff/approvals?tab=${tab}`
  const [undoing, setUndoing] = useState<ApprovalListItem | null>(null)

  return (
    <div className="md:flex md:gap-8">
      <section
        aria-label="신청 목록"
        className={cn('md:w-96 md:shrink-0', id ? 'hidden md:block' : 'block')}
      >
        <PageHeader
          title="가입 승인"
          description={
            tab === 'done'
              ? '처리한 신청을 되돌릴 수 있어요.'
              : `${TAB_LABEL[tab]} 중인 신청 ${list.data?.items.length ?? 0}건을 확인해 주세요.`
          }
        />

        <div role="tablist" aria-label="신청 상태" className="mx-5 mb-2 flex gap-1 md:mx-0">
          {APPROVAL_TABS.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={t === tab}
              onClick={() => setParams({ tab: t })}
              className={cn(
                'min-h-11 flex-1 border-b-2 px-2 text-label outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                t === tab
                  ? 'border-highlight font-bold'
                  : 'border-transparent font-normal text-muted-foreground',
              )}
            >
              {TAB_LABEL[t]}
              {t !== 'done' && counts ? ` ${counts[t]}` : ''}
            </button>
          ))}
        </div>

        {list.isPending && (
          <p className="px-5 py-4 text-label text-muted-foreground md:px-0">불러오는 중이에요</p>
        )}
        {list.isError && (
          <div className="flex flex-col items-start gap-3 px-5 py-4 md:px-0">
            <p role="alert" className="text-label text-destructive">
              목록을 불러오지 못했어요.
            </p>
            <Button variant="outline" onClick={() => void list.refetch()}>
              다시 불러오기
            </Button>
          </div>
        )}
        {list.data && list.data.items.length === 0 && (
          <p className="px-5 py-8 text-label font-normal text-muted-foreground md:px-0">
            {tab === 'waiting' ? '대기 중인 신청이 없어요.' : tab === 'rejected' ? '반려한 신청이 없어요.' : '처리한 신청이 없어요.'}
          </p>
        )}
        <ul aria-label={`${TAB_LABEL[tab]} 목록`} className="border-t border-border bg-card">
          {list.data?.items.map((item) => (
            <li key={item.id} className="flex items-stretch border-b border-border">
              <Link
                to={`/staff/approvals/${item.id}?tab=${tab}`}
                aria-current={item.id === id ? 'true' : undefined}
                className="flex min-h-18 min-w-0 flex-1 flex-col justify-center gap-0.5 px-5 py-3 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset aria-[current=true]:bg-muted md:px-3"
              >
                <span className="flex items-center gap-2">
                  <span className="truncate text-body font-bold">{item.name}</span>
                  {item.hasCandidate && (
                    <span className="shrink-0 bg-primary px-1.5 py-0.5 text-caption font-semibold text-primary-foreground">기존 단원 후보</span>
                  )}
                  {item.reapplied && (
                    <span className="shrink-0 border border-border px-1.5 py-0.5 text-caption text-muted-foreground">재신청</span>
                  )}
                </span>
                <span className="truncate text-caption text-muted-foreground">
                  {item.processed
                    ? `${actionLabel[item.processed.action]} · ${item.processed.summary}`
                    : [item.partName, providersLabel(item.providers)].filter(Boolean).join(' · ')}
                </span>
                <span className="text-caption text-muted-foreground">
                  {item.processed
                    ? `${formatKst(item.processed.at)} · ${item.processed.actorName}`
                    : item.appliedAt && formatKst(item.appliedAt)}
                </span>
              </Link>
              {item.processed && (
                <div className="flex items-center pr-4">
                  <Button variant="outline" size="xs" onClick={() => setUndoing(item)}>
                    되돌리기
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-label="신청 상세"
        className={cn('min-w-0 md:flex-1 md:border-l md:border-border md:pl-8', id ? 'block' : 'hidden md:block')}
      >
        {id ? (
          <Detail id={id} backTo={listUrl} onProcessed={() => navigate(listUrl)} />
        ) : (
          <p className="py-24 text-center text-label font-normal text-muted-foreground">
            왼쪽에서 신청을 골라 주세요.
          </p>
        )}
      </section>

      {undoing?.processed && (
        <UndoDialog
          id={undoing.id}
          name={undoing.name}
          action={undoing.processed.action}
          onClose={() => setUndoing(null)}
          onDone={() => setUndoing(null)}
        />
      )}
    </div>
  )
}

function Detail({
  id,
  backTo,
  onProcessed,
}: {
  id: string
  backTo: string
  onProcessed: () => void
}) {
  const detail = useApproval(id)
  if (detail.isPending) {
    return <p className="px-5 py-8 text-label text-muted-foreground md:px-0">불러오는 중이에요</p>
  }
  if (detail.isError) {
    return (
      <div className="flex flex-col items-start gap-3 px-5 py-8 md:px-0">
        <p role="alert" className="text-label text-destructive">
          신청을 불러오지 못했어요. 이미 처리됐거나 없는 신청일 수 있어요.
        </p>
        <Link to={backTo} className="text-label font-semibold underline underline-offset-4">
          목록으로
        </Link>
      </div>
    )
  }
  return <ApprovalDetailView key={id} detail={detail.data} backTo={backTo} onProcessed={onProcessed} />
}
