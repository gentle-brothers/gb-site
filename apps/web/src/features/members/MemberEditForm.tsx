import { useState, type FormEvent } from 'react'
import {
  KAKAO_TALK_ID_MAX_LENGTH,
  MEMBER_TYPE_LABEL,
  NAME_MAX_LENGTH,
  POSITION_LABEL,
  updateMemberSchema,
  type MemberDetail,
  type MemberType,
  type Position,
} from '@gentle-brothers/shared'
import { MonthPicker, type YearMonth } from '@/components/MonthPicker'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { formatPhone } from '@/features/approvals/labels'
import { useParts } from '@/features/parts/hooks'
import { FormCard, FormField, type Errors } from '@/features/registration/FormCard'
import { PartChips } from '@/features/registration/PartChips'
import { PastRecordFields, type ScoreDraft } from '@/features/registration/PastRecordFields'
import { useUpdateMember } from './hooks'
import { memberErrorMessage } from './labels'

/** 단원 정보 수정 (ST-02). 앱 권한과 상태는 여기서 바꾸지 않는다. */
export function MemberEditForm({
  member,
  onCancel,
  onSaved,
}: {
  member: MemberDetail
  onCancel: () => void
  onSaved: () => void
}) {
  const parts = useParts()
  const update = useUpdateMember(member.id)

  const initialJoined: YearMonth | null =
    member.joinedYear && member.joinedMonth ? { year: member.joinedYear, month: member.joinedMonth } : null
  const [name, setName] = useState(member.name)
  const [partId, setPartId] = useState(member.partId ?? '')
  const [joined, setJoined] = useState<YearMonth | null>(initialJoined)
  const [memberType, setMemberType] = useState<MemberType>(member.memberType)
  const [position, setPosition] = useState<Position>(member.position)
  const [isPartLeader, setIsPartLeader] = useState(member.isPartLeader)
  const [kakaoTalkId, setKakaoTalkId] = useState(member.kakaoTalkId ?? '')
  const [phone, setPhone] = useState(member.phone ? formatPhone(member.phone) : '')
  const [dates, setDates] = useState<string[]>(member.legacyDates)
  const [scores, setScores] = useState<ScoreDraft[]>(
    member.yearScores.map((s) => ({ year: String(s.year), score: s.score.toFixed(1) })),
  )
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)

  const clearError = (field: string) =>
    setErrors((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => key !== field && !key.startsWith(`${field}.`))),
    )

  const joinedChanged =
    joined !== null && (joined.year !== initialJoined?.year || joined.month !== initialJoined?.month)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setServerError(null)
    const parsed = updateMemberSchema.safeParse({
      name,
      partId,
      ...(joinedChanged && { joinedYear: joined.year, joinedMonth: joined.month }),
      memberType,
      position,
      isPartLeader,
      kakaoTalkId,
      phone: phone.trim() === '' ? null : phone,
      attendanceDates: dates.filter(Boolean),
      yearScores: scores
        .filter((s) => s.year || s.score)
        .map((s) => ({ year: Number(s.year), score: s.score === '' ? NaN : Number(s.score) })),
    })
    if (!parsed.success) {
      const next: Errors = {}
      for (const issue of parsed.error.issues) {
        const path = issue.path.join('.')
        next[path] ??= issue.message
        next[String(issue.path[0])] ??= issue.message
      }
      return setErrors(next)
    }
    setErrors({})
    update.mutate(parsed.data, {
      onSuccess: onSaved,
      onError: (error) => setServerError(memberErrorMessage(error)),
    })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <FormCard title="기본 정보">
        <FormField label="이름" required error={errors.name}>
          <Input
            aria-label="이름"
            value={name}
            maxLength={NAME_MAX_LENGTH}
            aria-invalid={errors.name ? true : undefined}
            onChange={(event) => {
              setName(event.target.value)
              clearError('name')
            }}
          />
        </FormField>

        <FormField label="파트" required error={errors.partId}>
          <PartChips
            parts={parts.data ?? []}
            value={partId}
            invalid={Boolean(errors.partId)}
            onChange={(id) => {
              setPartId(id)
              clearError('partId')
            }}
          />
        </FormField>

        <FormField
          label="입단년월"
          required
          hint={initialJoined ? undefined : '가입 승인으로 만든 단원은 월이 비어 있어요. 아는 경우에 골라 주세요.'}
          error={errors.joinedYear ?? errors.joinedMonth}
        >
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

        <label className="flex min-h-11 items-center gap-2 text-label font-normal">
          <Checkbox
            checked={isPartLeader}
            onCheckedChange={(checked) => setIsPartLeader(checked === true)}
            aria-label="파트장"
          />
          파트장 (파트마다 한 명)
        </label>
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
        <PastRecordFields
          dates={dates}
          setDates={setDates}
          scores={scores}
          setScores={setScores}
          errors={errors}
          clearError={clearError}
        />
      </FormCard>

      {serverError && (
        <p role="alert" className="text-label text-destructive">
          {serverError}
        </p>
      )}

      <div className="flex gap-2">
        <Button type="button" variant="outline" size="lg" className="flex-1" onClick={onCancel}>
          취소하기
        </Button>
        <Button type="submit" size="lg" className="flex-1" disabled={update.isPending}>
          저장하기
        </Button>
      </div>
    </form>
  )
}
