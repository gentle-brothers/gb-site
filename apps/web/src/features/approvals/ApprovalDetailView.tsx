import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ChevronLeft } from 'lucide-react'
import type { ApprovalDetail, MergeCandidate } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import {
  ApproveDialog,
  MergeConfirmDialog,
  MergePickDialog,
  RejectDialog,
  UndoDialog,
} from './dialogs'
import {
  candidateLoginLine,
  candidateSummary,
  formatKstLong,
  formatPhone,
  providersLabel,
} from './labels'

type Dialog =
  | { kind: 'approve' }
  | { kind: 'reject' }
  | { kind: 'undo' }
  | { kind: 'pick' }
  | { kind: 'merge'; candidate: MergeCandidate }
  | null

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center gap-4 border-b border-border py-1">
      <dt className="w-28 shrink-0 text-caption text-muted-foreground">{term}</dt>
      <dd className="min-w-0 break-words text-label">{children}</dd>
    </div>
  )
}

const matchText = (label: string, value: boolean | null) =>
  value === null ? null : (
    <span className={value ? 'text-highlight-text' : 'text-destructive'}>
      {label} {value ? '일치' : '다름'}
    </span>
  )

/** 가입 승인 상세 (ST-01). 처리를 마치면 onProcessed로 목록으로 돌려보낸다. */
export function ApprovalDetailView({
  detail,
  backTo,
  onProcessed,
}: {
  detail: ApprovalDetail
  backTo: string
  onProcessed: () => void
}) {
  const [dialog, setDialog] = useState<Dialog>(null)
  const close = () => setDialog(null)
  const done = () => {
    close()
    onProcessed()
  }
  const { candidates } = detail

  return (
    <article aria-label="신청 상세" className="pb-10">
      <header className="px-5 pt-2 pb-4 md:px-0 md:pt-6">
        <Link
          to={backTo}
          className="-ml-2 flex min-h-11 items-center text-caption font-semibold text-muted-foreground md:hidden"
        >
          <ChevronLeft aria-hidden className="size-4" /> 목록
        </Link>
        <h2 className="text-title">{detail.name}</h2>
        <p className="mt-1 text-label font-normal text-muted-foreground">
          {[detail.partName, detail.providers.length > 0 && `${providersLabel(detail.providers)}로 로그인`]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </header>

      <div className="flex flex-col gap-6 px-5 md:px-0">
        {detail.state === 'REJECTED' && detail.rejectReason && (
          <section aria-label="반려 사유" className="border border-destructive p-4">
            <h3 className="text-caption font-semibold text-destructive">반려 사유</h3>
            <p className="mt-1.5 text-label font-normal">{detail.rejectReason}</p>
          </section>
        )}

        <section aria-label="신청 내용">
          <h3 className="pb-2 text-caption font-semibold text-muted-foreground">신청 내용</h3>
          <dl className="border-t border-border">
            <Row term="파트">{detail.partName ?? '-'}</Row>
            <Row term="이름">{detail.name}</Row>
            <Row term="로그인 수단">{detail.providers.length > 0 ? providersLabel(detail.providers) : '-'}</Row>
            <Row term="카카오톡 ID">{detail.kakaoTalkId ?? '-'}</Row>
            <Row term="전화번호">{detail.phone ? formatPhone(detail.phone) : '입력 안 함'}</Row>
            {detail.appliedAt && <Row term="신청 시각">{formatKstLong(detail.appliedAt)}</Row>}
            {detail.privacyConsentedAt && (
              <Row term="개인정보 동의">{formatKstLong(detail.privacyConsentedAt)}</Row>
            )}
            {detail.reapplied && <Row term="재신청">반려 뒤 다시 신청했어요</Row>}
          </dl>
        </section>

        {detail.state === 'WAITING' && (
          <>
            <section aria-label="명단 대조" className="flex flex-col gap-3">
              <h3 className="text-caption font-semibold text-muted-foreground">명단 대조</h3>
              <p className="text-label font-normal">
                {candidates.length > 0
                  ? `이름이 같은 기존 단원이 ${candidates.length}명 있어요. 본인이 맞는지 확인하고 병합해 주세요.`
                  : '이름이 같은 기존 단원이 없어요. 새 신입으로 승인하거나, 이름이 다르게 등록된 단원이면 직접 찾아 병합해 주세요.'}
              </p>
              {candidates.map((candidate) => (
                <div key={candidate.id} className="flex flex-col gap-2 border border-border p-4">
                  <p className="text-body font-bold">{candidate.name}</p>
                  <p className="text-label font-normal">{candidateSummary(candidate)}</p>
                  <p className="text-caption text-muted-foreground">{candidateLoginLine(candidate)}</p>
                  {(candidate.kakaoTalkIdMatches !== null || candidate.phoneMatches !== null) && (
                    <p className="flex gap-3 text-caption font-semibold">
                      {matchText('카카오톡 ID', candidate.kakaoTalkIdMatches)}
                      {matchText('전화번호', candidate.phoneMatches)}
                    </p>
                  )}
                  <Button className="mt-1" onClick={() => setDialog({ kind: 'merge', candidate })}>
                    이 단원과 병합 승인
                  </Button>
                </div>
              ))}
            </section>

            <div className="flex flex-col gap-2 md:max-w-sm">
              <Button
                variant={candidates.length > 0 ? 'outline' : 'default'}
                size="lg"
                onClick={() => setDialog({ kind: 'approve' })}
              >
                새 신입으로 승인
              </Button>
              <Button variant="outline" size="lg" onClick={() => setDialog({ kind: 'pick' })}>
                {candidates.length > 0 ? '다른 단원 찾아 병합' : '기존 단원 찾아 병합'}
              </Button>
              <Button variant="ghost" size="lg" className="text-destructive" onClick={() => setDialog({ kind: 'reject' })}>
                반려하기
              </Button>
            </div>
          </>
        )}

        {detail.state !== 'WAITING' && (
          <div className="md:max-w-sm">
            <Button variant="outline" size="lg" className="w-full" onClick={() => setDialog({ kind: 'undo' })}>
              되돌리기
            </Button>
          </div>
        )}
      </div>

      {dialog?.kind === 'approve' && <ApproveDialog applicant={detail} onClose={close} onDone={done} />}
      {dialog?.kind === 'reject' && <RejectDialog applicant={detail} onClose={close} onDone={done} />}
      {dialog?.kind === 'undo' && (
        <UndoDialog id={detail.id} name={detail.name} onClose={close} onDone={done} />
      )}
      {dialog?.kind === 'pick' && (
        <MergePickDialog
          applicant={detail}
          onClose={close}
          onPick={(candidate) => setDialog({ kind: 'merge', candidate })}
        />
      )}
      {dialog?.kind === 'merge' && (
        <MergeConfirmDialog applicant={detail} candidate={dialog.candidate} onClose={close} onDone={done} />
      )}
    </article>
  )
}
