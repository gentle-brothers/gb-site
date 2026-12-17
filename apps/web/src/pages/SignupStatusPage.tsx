import { useState } from 'react'
import { Link, Navigate } from 'react-router'
import { NotificationPrompt } from '@/features/notifications/NotificationPrompt'
import { MemberStatus, type MySignup } from '@gentle-brothers/shared'
import { Button, buttonVariants } from '@/components/ui/button'
import { useMe } from '@/features/auth/hooks'
import { SignupLayout } from '@/features/signup/SignupLayout'
import { useMySignup, useRefreshApproval } from '@/features/signup/hooks'

const formatApplied = (iso: string) =>
  new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))

/** 승인 대기와 반려 안내 (AUTH-03). 승인되면 내 정보가 바뀌어 홈으로 넘어간다. */
export function SignupStatusPage() {
  const { data: me } = useMe()
  const { data: mine, isError } = useMySignup(me?.status)

  if (me && me.status !== MemberStatus.PENDING) return <Navigate to="/" replace />
  if (!mine && !isError) {
    return <p className="p-6 text-sm text-muted-foreground">불러오는 중이에요</p>
  }
  if (!mine) {
    return (
      <SignupLayout step="waiting">
        <p role="alert" className="px-5 text-label text-destructive">
          신청 정보를 불러오지 못했어요. 새로고침해 주세요.
        </p>
      </SignupLayout>
    )
  }
  if (mine.state === 'NOT_APPLIED') return <Navigate to="/signup" replace />

  return <Status mine={mine} />
}

function Status({ mine }: { mine: MySignup }) {
  const refresh = useRefreshApproval()
  const [checking, setChecking] = useState(false)
  const rejected = mine.state === 'REJECTED'

  const check = async () => {
    setChecking(true)
    try {
      await refresh()
    } finally {
      setChecking(false)
    }
  }

  return (
    <SignupLayout step={rejected ? 'rejected' : 'waiting'}>
      <div className="flex flex-col gap-6 px-5">
        <div>
          <h1 className="text-title">
            {rejected ? '신청이 반려됐어요' : '승인을 기다리고 있어요'}
          </h1>
          <p className="mt-2 text-label font-normal text-muted-foreground">
            {rejected
              ? '아래 사유를 확인하고 내용을 고쳐서 다시 신청할 수 있어요.'
              : '운영진이 신청 내용을 확인하고 있어요. 알림을 켜 두면 결과를 바로 알려 드려요.'}
          </p>
        </div>

        {rejected && mine.rejectReason && (
          <section aria-label="반려 사유" className="border border-destructive p-4">
            <h2 className="text-caption font-semibold text-destructive">반려 사유</h2>
            <p className="mt-1.5 text-label font-normal">{mine.rejectReason}</p>
          </section>
        )}

        {!rejected && (
          <NotificationPrompt title="승인 결과를 알림으로 받기" description="승인이나 반려가 되면 알려 드려요." />
        )}

        <section aria-label="내가 낸 신청">
          <h2 className="pb-2 text-caption font-semibold text-muted-foreground">
            내가 낸 신청
          </h2>
          <dl className="border-t border-border text-label">
            <Row term="파트" value={mine.partName ?? '-'} />
            <Row term="이름" value={mine.name} />
            <Row term="카카오톡 ID" value={mine.kakaoTalkId ?? '-'} />
            <Row
              term="전화번호"
              value={mine.hasPhone ? '입력함 (운영진만 볼 수 있어요)' : '입력 안 함'}
            />
            {mine.appliedAt && <Row term="신청 시각" value={formatApplied(mine.appliedAt)} />}
          </dl>
        </section>

        {rejected ? (
          <Link to="/signup" className={buttonVariants({ size: 'lg' })}>
            다시 신청하기
          </Link>
        ) : (
          <div className="flex flex-col gap-2">
            <Button size="lg" disabled={checking} onClick={() => void check()}>
              {checking ? '확인하는 중이에요' : '승인 상태 확인하기'}
            </Button>
            <Link
              to="/signup"
              className={buttonVariants({ variant: 'outline', size: 'lg' })}
            >
              신청 내용 수정하기
            </Link>
            <p className="pt-2 text-caption text-muted-foreground">
              오래 걸리면 운영진에게 카카오톡으로 문의해 주세요.
            </p>
          </div>
        )}
      </div>
    </SignupLayout>
  )
}

function Row({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex min-h-12 items-center gap-4 border-b border-border">
      <dt className="w-24 shrink-0 text-caption text-muted-foreground">{term}</dt>
      <dd className="min-w-0 break-words">{value}</dd>
    </div>
  )
}
