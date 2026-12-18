import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  KAKAO_TALK_ID_MAX_LENGTH,
  onboardingSchema,
  type OnboardingInfo,
} from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { meQueryKey, useMe } from '@/features/auth/hooks'
import { completeOnboarding, getOnboarding } from '@/features/invite/api'
import { InviteLayout } from '@/features/invite/InviteLayout'

type Field = 'kakaoTalkId' | 'phone' | 'privacyConsent'
type Errors = Partial<Record<Field, string>>

/** 남은 정보 작성 (AUTH-03). 초대 코드로 연결한 뒤 처음 한 번 적는다. */
export function InviteInfoPage() {
  const { data: me } = useMe()
  const info = useQuery({ queryKey: ['onboarding'], queryFn: getOnboarding, enabled: Boolean(me?.needsInfo) })

  if (me && !me.needsInfo) return <Navigate to="/" replace />
  return (
    <InviteLayout step={2}>
      {info.data ? (
        <InfoForm info={info.data} />
      ) : (
        <p className="px-5 text-label text-muted-foreground">
          {info.isError ? '정보를 불러오지 못했어요. 새로고침해 주세요.' : '불러오는 중이에요'}
        </p>
      )}
    </InviteLayout>
  )
}

function InfoForm({ info }: { info: OnboardingInfo }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const save = useMutation({ mutationFn: completeOnboarding })
  const [kakaoTalkId, setKakaoTalkId] = useState(info.kakaoTalkId ?? '')
  const [phone, setPhone] = useState('')
  const [consent, setConsent] = useState(false)
  const [errors, setErrors] = useState<Errors>({})

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    const body = { kakaoTalkId, phone, privacyConsent: consent as true }
    const parsed = onboardingSchema.safeParse(body)
    if (!parsed.success) {
      const next: Errors = {}
      for (const issue of parsed.error.issues) next[issue.path[0] as Field] ??= issue.message
      return setErrors(next)
    }
    setErrors({})
    save.mutate(body, {
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: meQueryKey })
        navigate('/', { replace: true })
      },
    })
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6 px-5">
      <div>
        <h1 className="text-title">정보 작성</h1>
        <p className="mt-2 text-label font-normal text-muted-foreground">남은 정보를 적으면 바로 이용할 수 있어요.</p>
      </div>

      <div className="border border-border bg-card p-4">
        <dl className="grid grid-cols-[5rem_1fr] gap-y-2 text-label">
          <dt className="font-normal text-muted-foreground">이름</dt>
          <dd>{info.name}</dd>
          <dt className="font-normal text-muted-foreground">파트</dt>
          <dd>{info.partName ?? '-'}</dd>
        </dl>
        <p className="mt-2 text-caption font-normal text-muted-foreground">틀리면 운영진에게 알려 주세요.</p>
      </div>

      <Labeled label="카카오톡 ID" required hint="단톡방 초대에 사용해요." error={errors.kakaoTalkId}>
        <Input
          aria-label="카카오톡 ID"
          value={kakaoTalkId}
          maxLength={KAKAO_TALK_ID_MAX_LENGTH}
          autoCapitalize="none"
          autoCorrect="off"
          placeholder="카카오톡 ID를 입력해 주세요"
          aria-invalid={errors.kakaoTalkId ? true : undefined}
          onChange={(event) => setKakaoTalkId(event.target.value)}
        />
      </Labeled>

      <Labeled
        label="전화번호"
        hint={info.hasPhone ? '이미 등록돼 있어요. 바꾸려면 새 번호를 입력해 주세요.' : '비상 연락에만 쓰고 운영진만 볼 수 있어요.'}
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
      {save.isError && (
        <p role="alert" className="text-label text-destructive">
          저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.
        </p>
      )}
      <Button type="submit" size="lg" disabled={save.isPending}>
        가입 완료하기
      </Button>
    </form>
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
