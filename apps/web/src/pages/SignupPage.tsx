import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import {
  ApiErrorCode,
  KAKAO_TALK_ID_MAX_LENGTH,
  MemberStatus,
  NAME_MAX_LENGTH,
  signupRequestSchema,
  type MySignup,
} from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useMe } from '@/features/auth/hooks'
import { usePartOptions } from '@/features/parts/hooks'
import { SignupLayout } from '@/features/signup/SignupLayout'
import { useMySignup, useSubmitSignup } from '@/features/signup/hooks'
import { ApiError } from '@/lib/api'

type Field = 'partId' | 'name' | 'kakaoTalkId' | 'phone' | 'privacyConsent'
type Errors = Partial<Record<Field, string>>

/** 가입 신청 (AUTH-02). 이미 낸 신청을 고치거나 반려 뒤 다시 신청할 때도 같은 화면을 쓴다. */
export function SignupPage() {
  const { data: me } = useMe()
  const { data: mine, isError } = useMySignup(me?.status)

  // 승인된 단원이 주소로 들어온 경우. RequireAuth가 보통 먼저 걸러 준다.
  if (me && me.status !== MemberStatus.PENDING) return <Navigate to="/" replace />
  if (!mine && !isError) {
    return <p className="p-6 text-sm text-muted-foreground">불러오는 중이에요</p>
  }
  if (!mine) {
    return (
      <SignupLayout step="apply">
        <p role="alert" className="px-5 text-label text-destructive">
          신청 정보를 불러오지 못했어요. 새로고침해 주세요.
        </p>
      </SignupLayout>
    )
  }
  return <SignupForm mine={mine} />
}

function SignupForm({ mine }: { mine: MySignup }) {
  const navigate = useNavigate()
  const options = usePartOptions()
  const submit = useSubmitSignup()
  const partItems = Object.fromEntries(
    (options.data ?? []).map((part) => [part.id, part.name]),
  )
  const editing = mine.state !== 'NOT_APPLIED'

  const [partId, setPartId] = useState(mine.partId ?? '')
  const [name, setName] = useState(mine.name)
  const [kakaoTalkId, setKakaoTalkId] = useState(mine.kakaoTalkId ?? '')
  const [phone, setPhone] = useState('')
  const [consent, setConsent] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    setServerError(null)
    const parsed = signupRequestSchema.safeParse({
      partId,
      name,
      kakaoTalkId,
      phone,
      privacyConsent: consent,
    })
    if (!parsed.success) {
      const next: Errors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as Field
        next[key] ??= issue.message
      }
      return setErrors(next)
    }
    setErrors({})
    submit.mutate(parsed.data, {
      onSuccess: () => navigate('/signup/status', { replace: true }),
      onError: (error) => {
        const gone =
          error instanceof ApiError && error.code === ApiErrorCode.PART_NOT_AVAILABLE
        if (gone) void options.refetch()
        setServerError(
          gone
            ? '고를 수 없는 파트예요. 목록을 새로 불러왔으니 다시 골라 주세요.'
            : '신청하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
        )
      },
    })
  }

  return (
    <SignupLayout step="apply">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6 px-5">
        <div>
          <h1 className="text-title">
            {mine.state === 'REJECTED' ? '다시 신청하기' : '가입 신청'}
          </h1>
          <p className="mt-2 text-label font-normal text-muted-foreground">
            운영진이 승인하면 일정과 출석을 쓸 수 있어요.
          </p>
        </div>

        <Labeled label="파트" required error={errors.partId}>
          <Select
            value={partId || null}
            items={partItems}
            onValueChange={(value) => setPartId(value ?? '')}
          >
            <SelectTrigger
              aria-label="파트"
              aria-invalid={errors.partId ? true : undefined}
              className="md:max-w-75"
            >
              <SelectValue placeholder="파트를 골라 주세요" />
            </SelectTrigger>
            <SelectContent>
              {options.data?.map((part) => (
                <SelectItem key={part.id} value={part.id}>
                  {part.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {options.isError && (
            <p role="alert" className="text-caption text-destructive">
              파트 목록을 불러오지 못했어요. 새로고침해 주세요.
            </p>
          )}
        </Labeled>

        <Labeled
          label="이름"
          required
          hint="기존 단원이면 명단에 있는 이름으로 입력해 주세요."
          error={errors.name}
        >
          <Input
            aria-label="이름"
            value={name}
            maxLength={NAME_MAX_LENGTH}
            autoComplete="name"
            placeholder="이름을 입력해 주세요"
            aria-invalid={errors.name ? true : undefined}
            className="md:max-w-75"
            onChange={(event) => setName(event.target.value)}
          />
        </Labeled>

        <Labeled
          label="카카오톡 ID"
          required
          hint="단톡방 초대에 사용해요."
          error={errors.kakaoTalkId}
        >
          <Input
            aria-label="카카오톡 ID"
            value={kakaoTalkId}
            maxLength={KAKAO_TALK_ID_MAX_LENGTH}
            autoCapitalize="none"
            autoCorrect="off"
            placeholder="카카오톡 ID를 입력해 주세요"
            aria-invalid={errors.kakaoTalkId ? true : undefined}
            className="md:max-w-75"
            onChange={(event) => setKakaoTalkId(event.target.value)}
          />
        </Labeled>

        <Labeled
          label="전화번호"
          hint={
            mine.hasPhone
              ? '이미 입력했어요. 바꾸려면 새 번호를 입력하고, 비워 두면 그대로 둬요.'
              : '비상 연락에만 쓰고 운영진만 볼 수 있어요.'
          }
          error={errors.phone}
        >
          <Input
            aria-label="전화번호"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            placeholder="010-1234-5678"
            aria-invalid={errors.phone ? true : undefined}
            className="md:max-w-75"
            onChange={(event) => setPhone(event.target.value)}
          />
        </Labeled>

        <fieldset
          className={`flex flex-col gap-3 border p-4 ${errors.privacyConsent ? 'border-destructive' : 'border-border'}`}
        >
          <legend className="sr-only">개인정보 수집·이용 동의</legend>
          <label className="flex min-h-11 items-center gap-3 text-label">
            <Checkbox
              checked={consent}
              aria-invalid={errors.privacyConsent ? true : undefined}
              onCheckedChange={setConsent}
            />
            <span>
              개인정보 수집·이용에 동의해요{' '}
              <span className="font-normal text-muted-foreground">(필수)</span>
            </span>
          </label>
          <dl className="grid grid-cols-[5rem_1fr] gap-x-3 gap-y-1.5 text-caption">
            <dt className="text-muted-foreground">수집 항목</dt>
            <dd>이름, 파트, 카카오톡 ID, 전화번호(선택)</dd>
            <dt className="text-muted-foreground">이용 목적</dt>
            <dd>출석 관리, 비상 연락, 단톡방 초대</dd>
            <dt className="text-muted-foreground">보관 기간</dt>
            <dd>탈단 후 1년이 지나면 연락처를 삭제해요</dd>
          </dl>
          <Link
            to="/privacy"
            className="flex min-h-11 items-center text-caption font-semibold text-highlight-text underline-offset-4 hover:underline"
          >
            처리방침 전문 보기 ›
          </Link>
          {errors.privacyConsent && (
            <p role="alert" className="text-caption text-destructive">
              {errors.privacyConsent}
            </p>
          )}
        </fieldset>

        {serverError && (
          <p role="alert" className="text-label text-destructive">
            {serverError}
          </p>
        )}

        <div className="flex flex-col gap-2 md:flex-row-reverse md:justify-start">
          <Button type="submit" size="lg" disabled={submit.isPending} className="md:min-w-48">
            {editing ? '수정해서 신청하기' : '신청하기'}
          </Button>
          {editing && (
            <Button type="button" variant="outline" size="lg" onClick={() => navigate('/signup/status')}>
              취소
            </Button>
          )}
        </div>
      </form>
    </SignupLayout>
  )
}

function Labeled({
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
    <div className="flex flex-col gap-1.5">
      <span className="text-label">
        {label}{' '}
        <span className="font-normal text-muted-foreground">
          ({required ? '필수' : '선택'})
        </span>
      </span>
      {hint && <span className="text-caption text-muted-foreground">{hint}</span>}
      {children}
      {error && (
        <p role="alert" className="text-caption text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
