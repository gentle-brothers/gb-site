import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { contactSchema, KAKAO_TALK_ID_MAX_LENGTH, type OnboardingInfo } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { SHEET_ON_MOBILE } from '@/features/invite-admin/dialogClass'
import { getOnboarding, updateContact } from '@/features/invite/api'

const queryKey = ['onboarding'] as const

type Errors = Partial<Record<'kakaoTalkId' | 'phone', string>>

function ContactDialog({ info, onClose }: { info: OnboardingInfo; onClose: () => void }) {
  const queryClient = useQueryClient()
  const save = useMutation({ mutationFn: updateContact })
  const [kakaoTalkId, setKakaoTalkId] = useState(info.kakaoTalkId ?? '')
  const [phone, setPhone] = useState('')
  const [errors, setErrors] = useState<Errors>({})

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const body = { kakaoTalkId, phone }
    const parsed = contactSchema.safeParse(body)
    if (!parsed.success) {
      const next: Errors = {}
      for (const issue of parsed.error.issues) next[issue.path[0] as keyof Errors] ??= issue.message
      return setErrors(next)
    }
    setErrors({})
    save.mutate(body, {
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey })
        onClose()
      },
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={`rounded-none ${SHEET_ON_MOBILE}`}>
        <DialogTitle>연락처 수정</DialogTitle>
        <DialogDescription>운영진만 볼 수 있어요. 비상 연락과 단톡방 초대에만 써요.</DialogDescription>
        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          <Field data-invalid={errors.kakaoTalkId ? true : undefined}>
            <FieldLabel htmlFor="contact-kakao">카카오톡 ID</FieldLabel>
            <Input
              id="contact-kakao"
              className="h-11"
              value={kakaoTalkId}
              maxLength={KAKAO_TALK_ID_MAX_LENGTH}
              autoCapitalize="none"
              autoCorrect="off"
              aria-invalid={errors.kakaoTalkId ? true : undefined}
              onChange={(e) => setKakaoTalkId(e.target.value)}
            />
            {errors.kakaoTalkId && <FieldError>{errors.kakaoTalkId}</FieldError>}
          </Field>
          <Field data-invalid={errors.phone ? true : undefined}>
            <FieldLabel htmlFor="contact-phone">전화번호</FieldLabel>
            <Input
              id="contact-phone"
              className="h-11"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder={info.hasPhone ? '바꾸려면 새 번호를 입력해 주세요' : '010-1234-5678'}
              value={phone}
              aria-invalid={errors.phone ? true : undefined}
              onChange={(e) => setPhone(e.target.value)}
            />
            {errors.phone ? (
              <FieldError>{errors.phone}</FieldError>
            ) : (
              info.hasPhone && <p className="text-caption text-muted-foreground">등록돼 있어요. 비워 두면 그대로 둬요.</p>
            )}
          </Field>
          {save.isError && (
            <p role="alert" className="text-label text-destructive">
              저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <DialogClose render={<Button type="button" variant="outline" />}>닫기</DialogClose>
            <Button type="submit" disabled={save.isPending}>
              저장하기
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** 내 정보의 연락처. 카카오톡 ID와 전화번호를 창에서 고친다. 전화번호 값은 내려받지 않는다. */
export function ContactSection() {
  const info = useQuery({ queryKey, queryFn: getOnboarding })
  const [open, setOpen] = useState(false)
  return (
    <section className="space-y-4">
      <h2 className="text-heading">연락처</h2>
      <div className="flex items-center justify-between gap-3 border border-border bg-card p-4">
        <dl className="grid grid-cols-[5rem_1fr] gap-y-1.5 text-label">
          <dt className="font-normal text-muted-foreground">카카오톡 ID</dt>
          <dd className="break-all">{info.data ? (info.data.kakaoTalkId ?? '미등록') : '-'}</dd>
          <dt className="font-normal text-muted-foreground">전화번호</dt>
          <dd>{info.data ? (info.data.hasPhone ? '등록됨' : '미등록') : '-'}</dd>
        </dl>
        <Button variant="outline" disabled={!info.data} onClick={() => setOpen(true)}>
          수정하기
        </Button>
      </div>
      {info.isError && (
        <p role="alert" className="text-caption text-destructive">
          연락처를 불러오지 못했어요.
        </p>
      )}
      {open && info.data && <ContactDialog info={info.data} onClose={() => setOpen(false)} />}
    </section>
  )
}
