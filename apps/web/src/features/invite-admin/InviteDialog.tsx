import { useState, type FormEvent } from 'react'
import { ApiErrorCode, inviteMemberSchema, NAME_MAX_LENGTH, type InviteDto, type MemberType } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ApiError } from '@/lib/api'
import { CodeView } from './CodeView'
import { SHEET_ON_MOBILE } from './dialogClass'
import { useInviteMember } from './hooks'
import { MemberTypeToggle } from './MemberTypeToggle'
import { PartSelect, type PartSelectItem } from './PartSelect'

/** 한 명 초대 */
export function InviteDialog({ parts, onClose }: { parts: PartSelectItem[]; onClose: () => void }) {
  const invite = useInviteMember()
  const [name, setName] = useState('')
  const [partId, setPartId] = useState('')
  const [memberType, setMemberType] = useState<MemberType>('NEW')
  const [message, setMessage] = useState<string | null>(null)
  const [done, setDone] = useState<{ name: string; invite: InviteDto } | null>(null)
  const duplicate = invite.error instanceof ApiError && invite.error.code === ApiErrorCode.MEMBER_DUPLICATE

  const clear = () => {
    setMessage(null)
    invite.reset()
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const body = { name, partId, memberType, allowDuplicate: duplicate }
    const parsed = inviteMemberSchema.safeParse(body)
    if (!parsed.success) return setMessage(parsed.error.issues[0]!.message)
    invite.mutate(parsed.data, {
      onSuccess: (result) => setDone({ name: parsed.data.name, invite: result.invite }),
    })
  }

  const error =
    message ??
    (duplicate
      ? '같은 이름과 파트의 단원이 이미 있어요. 다른 사람이면 한 번 더 눌러 주세요.'
      : invite.isError
        ? '만들지 못했어요. 잠시 뒤 다시 시도해 주세요.'
        : null)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className={SHEET_ON_MOBILE}>
        {done ? (
          <CodeView
            {...done}
            onAnother={() => {
              setDone(null)
              setName('')
              clear()
            }}
          />
        ) : (
          <form onSubmit={submit} noValidate className="grid gap-4">
            <DialogTitle>초대하기</DialogTitle>
            <DialogDescription>이름과 파트만 적으면 24시간 코드가 만들어져요.</DialogDescription>
            <Field>
              <FieldLabel htmlFor="invite-name">이름</FieldLabel>
              <Input
                id="invite-name"
                className="h-11"
                value={name}
                maxLength={NAME_MAX_LENGTH}
                onChange={(event) => {
                  setName(event.target.value)
                  clear()
                }}
              />
            </Field>
            <Field>
              <FieldLabel>파트</FieldLabel>
              <PartSelect
                label="파트"
                placeholder="파트를 골라 주세요"
                parts={parts}
                value={partId}
                onChange={(next) => {
                  setPartId(next)
                  clear()
                }}
                className="w-full"
              />
            </Field>
            <Field>
              <FieldLabel>신분</FieldLabel>
              <MemberTypeToggle value={memberType} onChange={setMemberType} />
            </Field>
            {error && (
              <p role="alert" className="text-label text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" size="lg" disabled={invite.isPending}>
              {duplicate ? '그래도 코드 만들기' : '코드 만들기'}
            </Button>
            <DialogClose render={<Button variant="outline" />}>닫기</DialogClose>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
