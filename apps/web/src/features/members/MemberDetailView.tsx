import { useState, type ReactNode } from 'react'
import {
  AUTH_PROVIDER_LABEL,
  MEMBER_TYPE_LABEL,
  POSITION_LABEL,
  ROLE_LABEL,
  type ChangeMemberStatusRequest,
  type MemberDetail,
} from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { FormCard } from '@/features/registration/FormCard'
import { formatKst, formatPhone } from '@/features/approvals/labels'
import { useChangeMemberStatus, useUnlinkAccount } from './hooks'
import { joinedLabel, memberErrorMessage, memberTags, statusLabel } from './labels'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-baseline gap-4">
      <dt className="w-24 shrink-0 text-caption text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-label font-normal">{children}</dd>
    </div>
  )
}

/** 단원 상세 (ST-02). 읽기 화면이고 수정은 onEdit으로 넘긴다. */
export function MemberDetailView({ member, onEdit }: { member: MemberDetail; onEdit: () => void }) {
  const changeStatus = useChangeMemberStatus(member.id)
  const unlink = useUnlinkAccount(member.id)
  const [leaving, setLeaving] = useState(false)
  const [unlinking, setUnlinking] = useState<MemberDetail['authAccounts'][number] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const setStatus = (status: ChangeMemberStatusRequest['status'], done?: () => void) => {
    setError(null)
    changeStatus.mutate(
      { status },
      { onSuccess: done, onError: (e) => setError(memberErrorMessage(e)) },
    )
  }
  const tags = memberTags(member)
  const pending = member.status === 'PENDING'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-title">{member.name}</h2>
          <p className="mt-1 text-label font-normal text-muted-foreground">
            {[member.partName, MEMBER_TYPE_LABEL[member.memberType]].filter(Boolean).join(' · ')}
            {tags.length > 0 && ` · ${tags.join(' · ')}`}
          </p>
        </div>
        {!pending && (
          <Button variant="outline" onClick={onEdit}>
            수정하기
          </Button>
        )}
      </div>

      {pending && (
        <p role="status" className="border border-border p-3 text-label font-normal">
          가입 승인을 기다리는 단원이에요. 승인, 병합, 반려는 가입 승인에서 처리해 주세요.
        </p>
      )}

      <FormCard title="기본 정보">
        <dl className="flex flex-col">
          <Row label="파트">{member.partName ?? '-'}</Row>
          <Row label="입단">{joinedLabel(member)}</Row>
          <Row label="구분">{MEMBER_TYPE_LABEL[member.memberType]}</Row>
          <Row label="직책">{POSITION_LABEL[member.position]}</Row>
          <Row label="파트장">{member.isPartLeader ? '예' : '아니요'}</Row>
          <Row label="앱 권한">
            {ROLE_LABEL[member.role]}
            <span className="ml-1 text-caption text-muted-foreground">(관리자만 변경)</span>
          </Row>
          <Row label="상태">{statusLabel(member.status)}</Row>
        </dl>
      </FormCard>

      <FormCard title="연락처" note="운영진만 볼 수 있어요">
        <dl className="flex flex-col">
          <Row label="카카오톡 ID">{member.kakaoTalkId ?? '-'}</Row>
          <Row label="전화번호">{member.phone ? formatPhone(member.phone) : '-'}</Row>
        </dl>
      </FormCard>

      <FormCard title="연도별 출석 점수">
        {member.yearScores.length === 0 ? (
          <p className="text-label font-normal text-muted-foreground">기록이 없어요.</p>
        ) : (
          <ul className="flex flex-col">
            {member.yearScores.map((s) => (
              <li key={s.year} className="flex min-h-11 items-baseline gap-4 text-label font-normal">
                <span className="w-24 shrink-0">{s.year}년</span>
                <span>{s.score.toFixed(1)}점</span>
                <span className="text-caption text-muted-foreground">앱 도입 전 기록</span>
              </li>
            ))}
          </ul>
        )}
      </FormCard>

      <FormCard title="로그인 수단">
        {member.authAccounts.length === 0 ? (
          <p className="text-label font-normal text-muted-foreground">
            연결된 로그인 수단이 없어요. 본인이 가입 신청하면 병합 승인으로 연결해요.
          </p>
        ) : (
          <ul className="flex flex-col">
            {member.authAccounts.map((a) => (
              <li key={a.id} className="flex min-h-11 items-center gap-4 text-label font-normal">
                <span className="w-24 shrink-0 font-bold">{AUTH_PROVIDER_LABEL[a.provider]}</span>
                <span className="flex-1 text-muted-foreground">연결됨 · {formatKst(a.linkedAt)}</span>
                <Button variant="outline" size="xs" onClick={() => setUnlinking(a)}>
                  해제하기
                </Button>
              </li>
            ))}
          </ul>
        )}
      </FormCard>

      <FormCard title="과거 출석 날짜" note="앱 도입 전">
        {member.legacyDates.length === 0 ? (
          <p className="text-label font-normal text-muted-foreground">기록이 없어요.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {member.legacyDates.map((d) => (
              <li key={d} className="border border-border px-2 py-1 text-caption">
                {d}
              </li>
            ))}
          </ul>
        )}
      </FormCard>

      {!pending && (
        <FormCard title="상태 관리">
          <div className="flex flex-wrap gap-2">
            {member.status !== 'ACTIVE' && (
              <Button variant="outline" disabled={changeStatus.isPending} onClick={() => setStatus('ACTIVE')}>
                활동으로 되돌리기
              </Button>
            )}
            {member.status === 'ACTIVE' && (
              <Button variant="outline" disabled={changeStatus.isPending} onClick={() => setStatus('ON_LEAVE')}>
                휴단으로 바꾸기
              </Button>
            )}
            {member.status !== 'LEFT' && (
              <Button variant="destructive" onClick={() => setLeaving(true)}>
                탈단 처리하기
              </Button>
            )}
          </div>
          {error && (
            <p role="alert" className="text-label text-destructive">
              {error}
            </p>
          )}
        </FormCard>
      )}

      <Dialog open={leaving} onOpenChange={(open) => !open && setLeaving(false)}>
        <DialogContent>
          <DialogTitle>탈단 처리할까요?</DialogTitle>
          <DialogDescription>
            {member.name} 단원의 로그인이 모두 끊기고 더 로그인할 수 없어요. 단원 기록과 출석 기록은 지워지지 않아요.
            언제든 활동으로 되돌릴 수 있어요.
          </DialogDescription>
          {error && (
            <p role="alert" className="text-caption text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setLeaving(false)}>
              취소하기
            </Button>
            <Button
              variant="destructive"
              disabled={changeStatus.isPending}
              onClick={() => setStatus('LEFT', () => setLeaving(false))}
            >
              탈단 처리하기
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!unlinking} onOpenChange={(open) => !open && setUnlinking(null)}>
        <DialogContent>
          <DialogTitle>{unlinking && AUTH_PROVIDER_LABEL[unlinking.provider]} 로그인을 해제할까요?</DialogTitle>
          <DialogDescription>
            {member.authAccounts.length === 1
              ? `마지막 로그인 수단이라 ${member.name} 단원이 더 로그인할 수 없어요. 본인이 다시 가입 신청하면 병합 승인으로 연결해요. `
              : ''}
            이미 로그인한 기기도 모두 로그아웃돼요.
          </DialogDescription>
          {unlink.isError && (
            <p role="alert" className="text-caption text-destructive">
              {memberErrorMessage(unlink.error)}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setUnlinking(null)}>
              취소하기
            </Button>
            <Button
              variant="destructive"
              disabled={unlink.isPending}
              onClick={() => unlinking && unlink.mutate(unlinking.id, { onSuccess: () => setUnlinking(null) })}
            >
              해제하기
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
