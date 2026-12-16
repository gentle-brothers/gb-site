import { useState, type FormEvent, type ReactNode } from 'react'
import {
  attendancePolicySchema,
  buildExample,
  type AttendancePolicyDto,
  type AttendancePolicyInput,
} from '@gentle-brothers/shared'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useAttendancePolicy, useSaveAttendancePolicy } from '@/features/attendance-policy/hooks'
import { FormCard } from '@/features/registration/FormCard'
import { cn } from '@/lib/utils'

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(iso))

type Draft = Record<keyof AttendancePolicyInput, string>
type Errors = Partial<Record<keyof AttendancePolicyInput, string>>

const draftOf = (p: AttendancePolicyDto): Draft => ({
  lateAfterMin: String(p.lateAfterMin),
  earlyLeaveBeforeMin: String(p.earlyLeaveBeforeMin),
  promotionAttendCount: String(p.promotionAttendCount),
  scorePresent: p.scorePresent.toFixed(1),
  scoreLate: p.scoreLate.toFixed(1),
  scoreEarlyLeave: p.scoreEarlyLeave.toFixed(1),
  scoreLateAndEarly: p.scoreLateAndEarly.toFixed(1),
})

/** 입력 중에 허용하는 글자. 숫자와 소수점만 받고, 범위와 소수 자릿수는 저장할 때 검사해 문구로 알려준다. */
const PATTERN = {
  minutes: /^\d{0,3}$/,
  count: /^\d{0,2}$/,
  score: /^\d{0,2}(\.\d{0,3})?$/,
}

/** 숫자 입력 칸과 단위. 칸 너비는 고정해서 단위가 입력 옆에 붙어 보이게 한다. */
function NumberInput({
  label,
  unit,
  value,
  pattern,
  error,
  onChange,
  inline,
}: {
  label: string
  unit: string
  value: string
  pattern: RegExp
  error?: string
  onChange: (value: string) => void
  /** 점수 줄처럼 이름을 왼쪽에 놓는 한 줄 형태 */
  inline?: boolean
}) {
  const input = (
    <div className="flex items-center gap-2">
      <Input
        aria-label={inline ? `${label} 점수` : label}
        inputMode="decimal"
        value={value}
        aria-invalid={error ? true : undefined}
        className="w-24 text-right"
        onChange={(event) => pattern.test(event.target.value) && onChange(event.target.value)}
      />
      <span className="min-w-6 whitespace-nowrap text-label font-normal">{unit}</span>
    </div>
  )
  return inline ? (
    <div>
      <div className="flex min-h-11 items-center gap-2">
        <span className="flex-1 text-label font-normal">{label}</span>
        {input}
      </div>
      {error && <FieldError className="mt-1">{error}</FieldError>}
    </div>
  ) : (
    input
  )
}

function RuleField({
  label,
  hint,
  error,
  children,
}: {
  label: string
  hint: string
  error?: string
  children: ReactNode
}) {
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel>{label}</FieldLabel>
      {children}
      <FieldDescription>{hint}</FieldDescription>
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}

function RulesForm({ policy }: { policy: AttendancePolicyDto }) {
  const save = useSaveAttendancePolicy()
  const saved = draftOf(policy)
  const [draft, setDraft] = useState<Draft>(saved)
  const [errors, setErrors] = useState<Errors>({})
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const dirty = (Object.keys(saved) as (keyof Draft)[]).some((key) => draft[key] !== saved[key])
  const set = (key: keyof Draft) => (value: string) => {
    setDraft((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
    setMessage(null)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const parsed = attendancePolicySchema.safeParse({
      lateAfterMin: draft.lateAfterMin === '' ? NaN : Number(draft.lateAfterMin),
      earlyLeaveBeforeMin: draft.earlyLeaveBeforeMin === '' ? NaN : Number(draft.earlyLeaveBeforeMin),
      promotionAttendCount: draft.promotionAttendCount === '' ? NaN : Number(draft.promotionAttendCount),
      scorePresent: draft.scorePresent === '' ? NaN : Number(draft.scorePresent),
      scoreLate: draft.scoreLate === '' ? NaN : Number(draft.scoreLate),
      scoreEarlyLeave: draft.scoreEarlyLeave === '' ? NaN : Number(draft.scoreEarlyLeave),
      scoreLateAndEarly: draft.scoreLateAndEarly === '' ? NaN : Number(draft.scoreLateAndEarly),
    })
    if (!parsed.success) {
      const next: Errors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof Draft
        // 비어 있거나 숫자가 아니면 zod의 기본 문구 대신 알아보기 쉬운 문구를 쓴다.
        next[key] ??= issue.message
      }
      setErrors(next)
      return setMessage({ kind: 'error', text: '입력을 확인해 주세요.' })
    }
    setErrors({})
    save.mutate(parsed.data, {
      onSuccess: (result) => {
        setDraft(draftOf(result))
        setMessage({ kind: 'ok', text: '저장했어요. 이후에 만드는 일정부터 새 규칙이 적용돼요.' })
      },
      onError: () => setMessage({ kind: 'error', text: '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }),
    })
  }

  const example = buildExample(draft)

  return (
    <form id="rules-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div role="note" className="border border-highlight bg-card px-4 py-3">
        <p className="text-label font-bold">이미 만든 일정에는 그 당시 규칙이 그대로 적용돼요</p>
        <p className="text-caption text-muted-foreground">
          저장하면 이후에 만드는 일정부터 새 규칙을 써요. 지금 규칙은 {formatDate(policy.effectiveFrom)}부터 적용 중이에요.
        </p>
      </div>

      <div className="grid items-start gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-4">
          <FormCard title="입장과 퇴장 기준">
            <RuleField
              label="지각 기준"
              hint={`시작 시각에서 ${draft.lateAfterMin || '○'}분이 지난 뒤 입장하면 지각이에요.`}
              error={errors.lateAfterMin}
            >
              <NumberInput label="지각 기준" unit="분" value={draft.lateAfterMin} pattern={PATTERN.minutes} error={errors.lateAfterMin} onChange={set('lateAfterMin')} />
            </RuleField>
            <RuleField
              label="조퇴 기준"
              hint={`종료 ${draft.earlyLeaveBeforeMin || '○'}분 전보다 일찍 퇴장하면 조퇴예요. 퇴장을 누르지 않으면 조퇴로 봐요.`}
              error={errors.earlyLeaveBeforeMin}
            >
              <NumberInput label="조퇴 기준" unit="분 전" value={draft.earlyLeaveBeforeMin} pattern={PATTERN.minutes} error={errors.earlyLeaveBeforeMin} onChange={set('earlyLeaveBeforeMin')} />
            </RuleField>
          </FormCard>

          <FormCard title="상태별 점수">
            <div className="flex flex-col gap-2">
              <NumberInput inline label="출석" unit="점" value={draft.scorePresent} pattern={PATTERN.score} error={errors.scorePresent} onChange={set('scorePresent')} />
              <NumberInput inline label="지각" unit="점" value={draft.scoreLate} pattern={PATTERN.score} error={errors.scoreLate} onChange={set('scoreLate')} />
              <NumberInput inline label="조퇴" unit="점" value={draft.scoreEarlyLeave} pattern={PATTERN.score} error={errors.scoreEarlyLeave} onChange={set('scoreEarlyLeave')} />
              <NumberInput inline label="지각 + 조퇴" unit="점" value={draft.scoreLateAndEarly} pattern={PATTERN.score} error={errors.scoreLateAndEarly} onChange={set('scoreLateAndEarly')} />
              <p className="text-caption text-muted-foreground">
                0.0 ~ 9.9점까지 입력할 수 있어요. 결석과 임시 출석 승인 대기는 점수가 없고 집계에서 빠져요.
              </p>
            </div>
          </FormCard>
        </div>

        <div className="flex flex-col gap-4">
          <FormCard title="신입 정단원 전환">
            <RuleField
              label="연습 출석 횟수"
              hint={`신입이 연습에 ${draft.promotionAttendCount || '○'}회 출석하면 운영진에게 정단원 전환 제안 알림이 가요.`}
              error={errors.promotionAttendCount}
            >
              <NumberInput label="연습 출석 횟수" unit="회" value={draft.promotionAttendCount} pattern={PATTERN.count} error={errors.promotionAttendCount} onChange={set('promotionAttendCount')} />
            </RuleField>
          </FormCard>

          <FormCard title="적용 예시" note="지금 입력한 값 기준">
            {example ? (
              <div>
                <p className="mb-1 text-caption text-muted-foreground">19:00 ~ 21:00 모임이라면</p>
                <ul>
                  {example.map((row, index) => (
                    <li
                      key={row.name}
                      className={cn('flex items-center gap-3 py-2.5', index < example.length - 1 && 'border-b border-border')}
                    >
                      <span className="w-21 shrink-0 whitespace-nowrap text-label font-bold">{row.name}</span>
                      <span className="min-w-0 flex-1 text-label font-normal text-muted-foreground">{row.rule}</span>
                      <span className="shrink-0 text-label font-bold">{row.score}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-label font-normal text-muted-foreground">
                지각 기준과 조퇴 기준을 입력하면 예시가 보여요.
              </p>
            )}
          </FormCard>
        </div>
      </div>

      {message && (
        <p role={message.kind === 'error' ? 'alert' : 'status'} className={cn('text-label', message.kind === 'error' ? 'text-destructive' : 'text-highlight-text')}>
          {message.text}
        </p>
      )}

      {/* 모바일은 하단 탭 바로 위에 고정해 한 손으로 누를 수 있게 한다. PC는 제목 오른쪽 버튼을 쓴다. */}
      <div className="sticky bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] -mx-5 border-t border-border bg-background px-5 py-3 md:hidden">
        <Button type="submit" size="lg" className="w-full" disabled={!dirty || save.isPending}>
          저장하기
        </Button>
      </div>
    </form>
  )
}

/** 출석 규칙 설정 (ST-06). 지각 기준과 점수를 코드에 박지 않고 운영진이 바꾼다. */
export function RulesPage() {
  const policy = useAttendancePolicy()
  return (
    <div className="mx-auto w-full max-w-4xl">
      <PageHeader
        title="출석 규칙"
        description="지각 기준과 점수를 정해요."
        action={
          <div className="hidden md:block">
            <Button type="submit" form="rules-form" disabled={policy.isPending || policy.isError}>
              저장하기
            </Button>
          </div>
        }
      />
      <div className="px-5 pb-10 md:px-0">
        {policy.isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
        {policy.isError && (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="text-label text-destructive">출석 규칙을 불러오지 못했어요.</p>
            <Button variant="outline" onClick={() => void policy.refetch()}>다시 불러오기</Button>
          </div>
        )}
        {policy.data && <RulesForm policy={policy.data} />}
      </div>
    </div>
  )
}
