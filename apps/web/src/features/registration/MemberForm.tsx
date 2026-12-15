import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Plus, X } from 'lucide-react'
import {
  ApiErrorCode,
  KAKAO_TALK_ID_MAX_LENGTH,
  MEMBER_TYPE_LABEL,
  NAME_MAX_LENGTH,
  POSITION_LABEL,
  registerMemberSchema,
  todayKst,
  type DuplicateMember,
  type MemberType,
  type Position,
} from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/DatePicker'
import { MonthPicker, type YearMonth } from '@/components/MonthPicker'
import { YearPicker } from '@/components/YearPicker'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { useParts } from '@/features/parts/hooks'
import { PartChips } from './PartChips'
import { ApiError } from '@/lib/api'
import { useCheckDuplicates, useRegisterMember } from './hooks'

const memberStatusLabel = (status: string) =>
  status === 'ON_LEAVE' ? '휴단' : status === 'LEFT' ? '탈단' : '활동'

type Errors = Record<string, string>

function FormField({
  label,
  required,
  hint,
  error,
  children,
}: {
  label: string
  required?: boolean
  hint?: string
  error?: string
  children: ReactNode
}) {
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel>
        {label}
        <span className="font-normal text-muted-foreground">({required ? '필수' : '선택'})</span>
      </FieldLabel>
      {children}
      {hint && <FieldDescription>{hint}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}

/** 묶음 카드. 비슷한 입력 항목을 하나로 묶어 보여 준다. */
function FormCard({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5 border border-border bg-card p-4">
      <h2 className="text-body font-bold">
        {title}
        {note && <span className="ml-2 text-caption font-normal text-muted-foreground">· {note}</span>}
      </h2>
      {children}
    </section>
  )
}

/** 단원 한 명 등록 (ST-11). 앱을 쓰기 전부터 있던 단원을 명단에 올린다. */
export function MemberForm() {
  const parts = useParts()
  const register = useRegisterMember()
  const check = useCheckDuplicates()

  const [name, setName] = useState('')
  const [partId, setPartId] = useState('')
  const [joined, setJoined] = useState<YearMonth | null>(null)
  const [memberType, setMemberType] = useState<MemberType>('REGULAR')
  const [position, setPosition] = useState<Position>('TUTTI')
  const [kakaoTalkId, setKakaoTalkId] = useState('')
  const [phone, setPhone] = useState('')
  const [dates, setDates] = useState<string[]>([])
  const [scores, setScores] = useState<{ year: string; score: string }[]>([])
  const [errors, setErrors] = useState<Errors>({})
  const [checked, setChecked] = useState<string | null>(null)
  const [duplicates, setDuplicates] = useState<DuplicateMember[]>([])
  const [serverError, setServerError] = useState<string | null>(null)
  const [registered, setRegistered] = useState<string | null>(null)

  /** 값을 고치면 그 칸의 오류 문구는 지운다. */
  const clearError = (field: string) =>
    setErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([key]) => key !== field && !key.startsWith(`${field}.`)),
      ),
    )

  const reset = () => {
    setName('')
    setJoined(null)
    setKakaoTalkId('')
    setPhone('')
    setDates([])
    setScores([])
    setMemberType('REGULAR')
    setPosition('TUTTI')
    setErrors({})
    setDuplicates([])
  }

  // 이름과 파트를 모두 넣으면 같은 이름과 파트의 단원이 있는지 알아서 확인한다.
  const checkMutate = check.mutate
  useEffect(() => {
    if (!name.trim() || !partId) return
    const timer = setTimeout(
      () =>
        checkMutate(
          { name, partId },
          {
            onSuccess: (found) => {
              setDuplicates(found)
              setChecked(`${name}|${partId}`)
            },
          },
        ),
      400,
    )
    return () => clearTimeout(timer)
  }, [name, partId, checkMutate])

  const runCheck = () => {
    if (!name.trim() || !partId) {
      return setErrors((e) => ({
        ...e,
        ...(name.trim() ? {} : { name: '이름을 입력해 주세요' }),
        ...(partId ? {} : { partId: '파트를 먼저 골라 주세요' }),
      }))
    }
    check.mutate(
      { name, partId },
      {
        onSuccess: (found) => {
          setDuplicates(found)
          setChecked(`${name}|${partId}`)
          setRegistered(null)
        },
        onError: () => setServerError('중복을 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.'),
      },
    )
  }

  const submit = (event: FormEvent, allowDuplicate = false) => {
    event.preventDefault()
    setServerError(null)
    setRegistered(null)
    const parsed = registerMemberSchema.safeParse({
      name,
      partId,
      joinedYear: joined?.year,
      joinedMonth: joined?.month,
      memberType,
      position,
      kakaoTalkId,
      phone,
      attendanceDates: dates.filter(Boolean),
      yearScores: scores
        .filter((s) => s.year || s.score)
        .map((s) => ({ year: Number(s.year), score: s.score === '' ? NaN : Number(s.score) })),
      allowDuplicate,
    })
    if (!parsed.success) {
      const next: Errors = {}
      for (const issue of parsed.error.issues) {
        const path = issue.path.join('.')
        const field = String(issue.path[0])
        next[path] ??= issue.message
        next[field] ??= issue.message
      }
      return setErrors(next)
    }
    setErrors({})
    register.mutate(parsed.data, {
      onSuccess: () => {
        setRegistered(`${parsed.data.name} 단원을 등록했어요.`)
        reset()
      },
      onError: (error) => {
        if (error instanceof ApiError && error.code === ApiErrorCode.MEMBER_DUPLICATE) {
          return runCheck()
        }
        setServerError(
          error instanceof ApiError && error.status === 403
            ? '운영진만 등록할 수 있어요.'
            : '등록하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
        )
      },
    })
  }

  const duplicated = duplicates.length > 0

  return (
    <form
      onSubmit={(event) => submit(event, duplicated)}
      noValidate
      className="flex flex-col gap-4 px-5 pb-10"
    >
      <FormCard title="기본 정보">
      <FormField label="이름" required error={errors.name}>
        <div>
          <Input
            aria-label="이름"
            value={name}
            maxLength={NAME_MAX_LENGTH}
            aria-invalid={errors.name ? true : undefined}
            onChange={(event) => {
              setName(event.target.value)
              setDuplicates([])
              clearError('name')
            }}
          />
        </div>
        {duplicated && (
          <div role="alert" className="flex flex-col gap-1 border border-destructive p-3">
            <p className="text-label">
              같은 이름과 파트의 단원이 이미 있어요. 이미 등록된 단원이면 등록하지 않아도 돼요.
            </p>
            {duplicates.map((d) => (
              <p key={d.id} className="text-caption font-normal text-muted-foreground">
                {d.name} · {d.partName}
                {d.joinedYear ? ` · ${d.joinedYear}년${d.joinedMonth ? ` ${d.joinedMonth}월` : ''} 입단` : ''} · {memberStatusLabel(d.status)}
              </p>
            ))}
          </div>
        )}
        {checked === `${name}|${partId}` && !duplicated && (
          <p className="text-caption text-muted-foreground">같은 이름과 파트의 단원이 없어요.</p>
        )}
      </FormField>

      <FormField label="파트" required error={errors.partId}>
        <PartChips
          parts={parts.data ?? []}
          value={partId}
          invalid={Boolean(errors.partId)}
          onChange={(id) => {
            setPartId(id)
            setDuplicates([])
            clearError('partId')
          }}
        />
      </FormField>

      <FormField label="입단년월" required error={errors.joinedYear ?? errors.joinedMonth}>
        <MonthPicker
          aria-label="입단년월"
          value={joined}
          invalid={Boolean(errors.joinedYear ?? errors.joinedMonth)}
          onChange={(value) => {
            setJoined(value)
            clearError('joinedYear')
            clearError('joinedMonth')
          }}
        />
      </FormField>

      <FormField label="구분" required>
        <RadioGroup
          value={memberType}
          onValueChange={(value) => setMemberType(value as MemberType)}
          className="flex gap-6"
          aria-label="구분"
        >
          {(Object.keys(MEMBER_TYPE_LABEL) as MemberType[]).map((type) => (
            <label key={type} className="flex min-h-11 items-center gap-2 text-label font-normal">
              <RadioGroupItem value={type} />
              {MEMBER_TYPE_LABEL[type]}
            </label>
          ))}
        </RadioGroup>
      </FormField>

      <FormField label="직책">
        <RadioGroup
          value={position}
          onValueChange={(value) => setPosition(value as Position)}
          className="flex flex-wrap gap-x-6"
          aria-label="직책"
        >
          {(Object.keys(POSITION_LABEL) as Position[]).map((p) => (
            <label key={p} className="flex min-h-11 items-center gap-2 text-label font-normal">
              <RadioGroupItem value={p} />
              {POSITION_LABEL[p]}
            </label>
          ))}
        </RadioGroup>
      </FormField>

      </FormCard>

      <FormCard title="연락처" note="운영진만 볼 수 있어요">
      <FormField label="카카오톡 ID" error={errors.kakaoTalkId}>
        <Input
          aria-label="카카오톡 ID"
          value={kakaoTalkId}
          maxLength={KAKAO_TALK_ID_MAX_LENGTH}
          autoCapitalize="none"
          onChange={(event) => {
            setKakaoTalkId(event.target.value)
            clearError('kakaoTalkId')
          }}
        />
      </FormField>

      <FormField label="전화번호" error={errors.phone}>
        <Input
          aria-label="전화번호"
          type="tel"
          inputMode="tel"
          value={phone}
          placeholder="010-1234-5678"
          aria-invalid={errors.phone ? true : undefined}
          onChange={(event) => {
            setPhone(event.target.value)
            clearError('phone')
          }}
        />
      </FormField>

      </FormCard>

      <FormCard title="과거 기록" note="선택">
      <FormField
        label="과거 출석 날짜"
        hint="날짜만 기록하고 출석 점수와 통계에는 넣지 않아요. 신입이면 정단원 조건 횟수에는 더해요."
      >
        <div className="flex flex-col gap-2">
          {dates.map((date, i) => (
            <div key={i} className="flex flex-col gap-1">
              <div className="flex gap-2">
                <DatePicker
                  aria-label={`과거 출석 날짜 ${i + 1}`}
                  value={date}
                  max={todayKst()}
                  className="flex-1"
                  invalid={Boolean(errors[`attendanceDates.${i}`])}
                  onChange={(value) => {
                    setDates((list) => list.map((d, j) => (j === i ? value : d)))
                    clearError(`attendanceDates.${i}`)
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`날짜 ${i + 1} 지우기`}
                  onClick={() => setDates((list) => list.filter((_, j) => j !== i))}
                >
                  <X aria-hidden />
                </Button>
              </div>
              {errors[`attendanceDates.${i}`] && (
                <p role="alert" className="text-caption text-destructive">
                  {errors[`attendanceDates.${i}`]}
                </p>
              )}
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            className="self-start"
            onClick={() => setDates((list) => [...list, ''])}
          >
            <Plus aria-hidden /> 날짜 추가
          </Button>
        </div>
      </FormField>

      <FormField label="앱 도입 전 연도별 점수" hint="참고용이에요. 앱의 통계와 순위에는 넣지 않아요." error={errors.yearScores}>
        <div className="flex flex-col gap-2">
          {scores.map((item, i) => (
            <div key={i} className="flex flex-col gap-1">
              <div className="flex gap-2">
                <YearPicker
                  aria-label={`연도 ${i + 1}`}
                  value={item.year ? Number(item.year) : null}
                  invalid={Boolean(errors[`yearScores.${i}.year`])}
                  className="flex-1"
                  onChange={(year) => {
                    setScores((list) => list.map((s, j) => (j === i ? { ...s, year: String(year) } : s)))
                    clearError(`yearScores.${i}`)
                  }}
                />
                <Input
                  aria-label={`점수 ${i + 1}`}
                  type="text"
                  inputMode="decimal"
                  value={item.score}
                  placeholder="점수"
                  aria-invalid={errors[`yearScores.${i}.score`] ? true : undefined}
                  className="w-32"
                  onChange={(event) => {
                    // 숫자와 소수점 한 개만, 소수점 아래는 한 자리까지 입력할 수 있다.
                    const next = event.target.value
                    if (!/^\d{0,3}(\.\d?)?$/.test(next)) return
                    setScores((list) => list.map((s, j) => (j === i ? { ...s, score: next } : s)))
                    clearError(`yearScores.${i}`)
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`연도 ${i + 1} 지우기`}
                  onClick={() => setScores((list) => list.filter((_, j) => j !== i))}
                >
                  <X aria-hidden />
                </Button>
              </div>
              {(errors[`yearScores.${i}.year`] || errors[`yearScores.${i}.score`]) && (
                <p role="alert" className="text-caption text-destructive">
                  {errors[`yearScores.${i}.year`] ?? errors[`yearScores.${i}.score`]}
                </p>
              )}
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            className="self-start"
            onClick={() => setScores((list) => [...list, { year: '', score: '' }])}
          >
            <Plus aria-hidden /> 연도 추가
          </Button>
        </div>
      </FormField>

      </FormCard>

      {registered && (
        <p role="status" className="text-label text-highlight-text">
          {registered}
        </p>
      )}
      {serverError && (
        <p role="alert" className="text-label text-destructive">
          {serverError}
        </p>
      )}

      <div>
        <Button type="submit" size="lg" className="w-full" disabled={register.isPending}>
          {duplicated ? '중복이어도 등록하기' : '등록하기'}
        </Button>
      </div>
    </form>
  )
}
