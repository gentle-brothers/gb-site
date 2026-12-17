import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiErrorCode, INVITE_CODE_LENGTH, MemberStatus } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { useLogout, useMe } from '@/features/auth/hooks'
import { redeemInvite } from '@/features/invite/api'
import { InviteLayout } from '@/features/invite/InviteLayout'
import { clearInviteCode, stashedInviteCode } from '@/features/invite/pendingCode'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'

/** 초대 코드 입력 (AUTH-02). 로그인했지만 아직 단원에 연결되지 않은 계정이 온다. */
export function InviteCodePage() {
  const { data: me, isPending } = useMe()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const logout = useLogout()
  const redeem = useMutation({ mutationFn: redeemInvite })
  const [code, setCode] = useState(stashedInviteCode)
  const error = redeem.error instanceof ApiError ? redeem.error : null
  const locked = error?.code === ApiErrorCode.INVITE_LOCKED

  const relogin = () => logout.mutate(undefined, { onSuccess: () => navigate('/login', { replace: true }) })

  if (isPending) return <p className="p-6 text-sm text-muted-foreground">불러오는 중이에요</p>
  if (me && me.status !== MemberStatus.PENDING) return <Navigate to="/" replace />

  const submit = (event: FormEvent) => {
    event.preventDefault()
    redeem.mutate(code, {
      onSuccess: async () => {
        clearInviteCode()
        queryClient.clear()
        navigate('/', { replace: true })
      },
    })
  }

  return (
    <InviteLayout step={1}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-5">
        <div>
          <h1 className="text-title">초대 코드 입력</h1>
          <p className="mt-2 text-label font-normal text-muted-foreground">운영진에게 받은 6자리 코드를 입력해 주세요.</p>
        </div>

        {/* 입력 칸 하나를 6칸 위에 겹쳐, 붙여넣기와 숫자 키보드를 그대로 쓴다. */}
        <div className="relative">
          <div aria-hidden className="grid grid-cols-6 gap-2">
            {Array.from({ length: INVITE_CODE_LENGTH }, (_, i) => (
              <span
                key={i}
                className={cn(
                  'flex h-14 items-center justify-center border bg-card text-title',
                  error ? 'border-destructive' : i === code.length ? 'border-highlight' : 'border-input',
                )}
              >
                {code[i]}
              </span>
            ))}
          </div>
          <input
            aria-label="초대 코드"
            aria-invalid={error ? true : undefined}
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            value={code}
            className="absolute inset-0 w-full cursor-text text-body opacity-0"
            onChange={(event) => {
              setCode(event.target.value.replace(/\D/g, '').slice(0, INVITE_CODE_LENGTH))
              redeem.reset()
            }}
          />
        </div>

        {redeem.isError && (
          <p role="alert" className="text-label text-destructive">
            {error && error.status < 500 ? error.message : '확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.'}
          </p>
        )}

        {error?.code === ApiErrorCode.INVITE_SESSION_EXPIRED ? (
          <Button type="button" size="lg" onClick={relogin}>
            다시 로그인하기
          </Button>
        ) : (
          <Button type="submit" size="lg" disabled={code.length < INVITE_CODE_LENGTH || locked || redeem.isPending}>
            확인하기
          </Button>
        )}

        <div className="border border-border bg-card p-4">
          <p className="text-label">코드가 없거나 만료됐나요?</p>
          <p className="mt-1 text-caption font-normal text-muted-foreground">
            운영진에게 새 코드를 요청해 주세요. 초대받은 단원만 이용할 수 있어요.
          </p>
        </div>
        <button type="button" className="min-h-11 self-start text-label font-bold text-highlight-text" onClick={relogin}>
          다른 계정으로 로그인하기
        </button>
      </form>
    </InviteLayout>
  )
}
