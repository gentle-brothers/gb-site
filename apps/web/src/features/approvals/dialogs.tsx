import { useState, type FormEvent, type ReactNode } from 'react'
import {
  approveMemberSchema,
  MemberApprovalAction,
  rejectMemberSchema,
  REJECT_REASON_MAX_LENGTH,
  type ApprovalDetail,
  type MergeCandidate,
} from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  useApprove,
  useMerge,
  useMergeTargets,
  useReject,
  useUndo,
} from './hooks'
import {
  actionLabel,
  approvalErrorMessage,
  candidateLoginLine,
  candidateSummary,
  providerLabel,
  providersLabel,
} from './labels'

function ErrorLine({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-caption text-destructive">
      {children}
    </p>
  )
}

const kstYear = () =>
  Number(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
    }).format(new Date()),
  )

/** 새 신입으로 승인. 입단년도는 승인한 해가 기본이고 고칠 수 있다. */
export function ApproveDialog({
  applicant,
  onClose,
  onDone,
}: {
  applicant: ApprovalDetail
  onClose: () => void
  onDone: () => void
}) {
  const approve = useApprove()
  const [year, setYear] = useState(String(kstYear()))
  const [error, setError] = useState<string | null>(null)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const parsed = approveMemberSchema.safeParse({ joinedYear: Number(year) })
    if (!parsed.success) return setError('입단년도를 확인해 주세요 (2000~2100)')
    setError(null)
    approve.mutate(
      { id: applicant.id, joinedYear: parsed.data.joinedYear },
      { onSuccess: onDone, onError: (e) => setError(approvalErrorMessage(e)) },
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogTitle>{applicant.name} 님을 새 신입으로 승인할까요?</DialogTitle>
          <DialogDescription>
            승인하면 신입으로 시작하고, 연습 일정만 쓸 수 있어요. 연습 3회 출석 뒤에 정단원으로 바꿀 수 있어요.
          </DialogDescription>
          <label className="flex flex-col gap-1.5 text-label">
            입단년도
            <Input
              type="number"
              inputMode="numeric"
              value={year}
              aria-invalid={error ? true : undefined}
              className="w-32"
              onChange={(event) => setYear(event.target.value)}
            />
          </label>
          {error && <ErrorLine>{error}</ErrorLine>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              취소
            </Button>
            <Button type="submit" disabled={approve.isPending}>
              승인하기
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const REJECT_PRESETS = [
  { label: '명단에서 확인되지 않아요', text: '명단에서 확인되지 않는 이름이에요. 기존 단원이시면 명단에 있는 이름으로 다시 신청해 주세요.' },
  { label: '파트가 맞지 않아요', text: '선택한 파트가 명단과 달라요. 파트를 확인해서 다시 신청해 주세요.' },
  { label: '중복 신청이에요', text: '이미 같은 내용으로 신청이 들어와 있어요. 먼저 낸 신청을 기다려 주세요.' },
]

/** 반려. 사유는 신청자에게 그대로 보인다. */
export function RejectDialog({
  applicant,
  onClose,
  onDone,
}: {
  applicant: ApprovalDetail
  onClose: () => void
  onDone: () => void
}) {
  const reject = useReject()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const parsed = rejectMemberSchema.safeParse({ reason })
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? null)
    setError(null)
    reject.mutate(
      { id: applicant.id, reason: parsed.data.reason },
      { onSuccess: onDone, onError: (e) => setError(approvalErrorMessage(e)) },
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogTitle>{applicant.name} 님의 신청을 반려할까요?</DialogTitle>
          <DialogDescription>
            신청자에게 그대로 보여요. 고쳐서 다시 신청할 수 있도록 알려 주세요.
          </DialogDescription>
          <div className="flex flex-wrap gap-2">
            {REJECT_PRESETS.map((preset) => (
              <Button
                key={preset.label}
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setReason(preset.text)}
              >
                {preset.label}
              </Button>
            ))}
          </div>
          <label className="flex flex-col gap-1.5 text-label">
            반려 사유
            <Textarea
              value={reason}
              maxLength={REJECT_REASON_MAX_LENGTH}
              aria-invalid={error ? true : undefined}
              onChange={(event) => setReason(event.target.value)}
            />
            <span className="self-end text-caption font-normal text-muted-foreground">
              {reason.length}/{REJECT_REASON_MAX_LENGTH}
            </span>
          </label>
          {error && <ErrorLine>{error}</ErrorLine>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              취소
            </Button>
            <Button type="submit" disabled={reject.isPending}>
              반려하기
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** 되돌리기 확인. action을 알면 무엇을 되돌리는지 제목에 적는다. */
export function UndoDialog({
  id,
  name,
  action,
  onClose,
  onDone,
}: {
  id: string
  name: string
  action?: MemberApprovalAction
  onClose: () => void
  onDone: () => void
}) {
  const undo = useUndo()
  const [error, setError] = useState<string | null>(null)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <div className="flex flex-col gap-4">
          <DialogTitle>
            {name} 님 신청의 {action ? `${actionLabel[action]} ` : ''}처리를 되돌릴까요?
          </DialogTitle>
          <DialogDescription>
            신청이 다시 대기로 돌아가고, 신청자는 승인 대기 화면으로 돌아가요.
            {action === MemberApprovalAction.MERGE &&
              ' 기존 단원에게 연결했던 로그인 수단은 신청자에게 돌아가요.'}
          </DialogDescription>
          <p className="text-caption text-muted-foreground">
            승인 뒤에 출석이나 투표 기록이 있으면 되돌릴 수 없어요. 이 처리는 이력에 남아요.
          </p>
          {error && <ErrorLine>{error}</ErrorLine>}
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              취소
            </Button>
            <Button
             
             
              disabled={undo.isPending}
              onClick={() =>
                undo.mutate(id, {
                  onSuccess: onDone,
                  onError: (e) => setError(approvalErrorMessage(e)),
                })
              }
            >
              되돌리기
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** 병합 확인. 같은 종류의 로그인 수단이 이미 있으면 교체 병합에 동의해야 진행된다. */
export function MergeConfirmDialog({
  applicant,
  candidate,
  onClose,
  onDone,
}: {
  applicant: ApprovalDetail
  candidate: MergeCandidate
  onClose: () => void
  onDone: () => void
}) {
  const merge = useMerge()
  const overlap = candidate.providers.filter((p) => applicant.providers.includes(p))
  const [replace, setReplace] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const needsReplace = overlap.length > 0

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <div className="flex flex-col gap-4">
          <DialogTitle>{candidate.name} 단원과 병합할까요?</DialogTitle>
          <DialogDescription>
            {applicant.name} 님의 {providersLabel(applicant.providers)} 로그인이 이 단원에게 연결돼요. 이 단원의
            이름, 파트, 신분, 출석 기록은 그대로예요.
          </DialogDescription>
          <p className="text-label font-normal">
            {candidateSummary(candidate)}
            <br />
            <span className="text-caption text-muted-foreground">{candidateLoginLine(candidate)}</span>
          </p>
          <p className="text-caption text-muted-foreground">
            연락처는 이 단원에게 없을 때만 신청서 값으로 채워요.
          </p>

          {needsReplace && (
            <label className="flex items-start gap-3 border border-destructive p-3 text-label">
              <Checkbox checked={replace} onCheckedChange={setReplace} />
              <span>
                이미 연결된 {overlap.map(providerLabel).join(', ')} 로그인이 있어요.{' '}
                <span className="font-normal">
                  기존 연결을 해제하고 신청자의 로그인으로 교체해요. 이력에 남아요.
                </span>
              </span>
            </label>
          )}
          {error && <ErrorLine>{error}</ErrorLine>}
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              취소
            </Button>
            <Button
             
             
              disabled={merge.isPending || (needsReplace && !replace)}
              onClick={() =>
                merge.mutate(
                  { id: applicant.id, targetMemberId: candidate.id, replaceExisting: needsReplace && replace },
                  { onSuccess: onDone, onError: (e) => setError(approvalErrorMessage(e)) },
                )
              }
            >
              {needsReplace ? '교체해서 병합하기' : '병합하기'}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** 병합할 단원 직접 찾기. 고르면 병합 확인 창으로 넘어간다. */
export function MergePickDialog({
  applicant,
  onClose,
  onPick,
}: {
  applicant: ApprovalDetail
  onClose: () => void
  onPick: (candidate: MergeCandidate) => void
}) {
  const [q, setQ] = useState('')
  const targets = useMergeTargets(applicant.id, q.trim())

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle>병합할 단원 찾기</DialogTitle>
        <DialogDescription>
          선택하면 병합 확인 창이 떠요. 이미 같은 로그인 수단이 있으면 교체 병합으로 안내해요.
        </DialogDescription>
        <Input
          autoFocus
          aria-label="이름 검색"
          placeholder="이름 또는 초성으로 검색 (예: ㅎㄱㄷ)"
          value={q}
          onChange={(event) => setQ(event.target.value)}
        />
        {targets.isError && <ErrorLine>목록을 불러오지 못했어요.</ErrorLine>}
        <ul aria-label="검색 결과" className="max-h-80 overflow-y-auto border-t border-border">
          {targets.data?.map((candidate) => {
            const overlap = candidate.providers.some((p) => applicant.providers.includes(p))
            return (
              <li key={candidate.id}>
                <button
                  type="button"
                  onClick={() => onPick(candidate)}
                  className="flex min-h-16 w-full flex-col justify-center border-b border-border px-1 py-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                >
                  <span className="text-body font-bold">{candidate.name}</span>
                  <span className="text-caption text-muted-foreground">{candidateSummary(candidate)}</span>
                  <span className="text-caption text-muted-foreground">
                    {candidateLoginLine(candidate)}
                    {overlap && ' · 교체 병합 필요'}
                  </span>
                </button>
              </li>
            )
          })}
          {targets.data?.length === 0 && (
            <li className="py-6 text-center text-label font-normal text-muted-foreground">
              찾는 단원이 없어요
            </li>
          )}
        </ul>
        <Button variant="outline" onClick={onClose}>
          닫기
        </Button>
      </DialogContent>
    </Dialog>
  )
}
