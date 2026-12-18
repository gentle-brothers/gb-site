import type { InviteDto } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { copyInvite, inviteMessage } from './message'

/** 코드를 만든 직후: 코드, 보낼 문구, 복사 */
export function CodeView({ name, invite, onAnother }: { name: string; invite: InviteDto; onAnother?: () => void }) {
  return (
    <>
      <DialogTitle>초대 코드를 만들었어요</DialogTitle>
      <DialogDescription>문구를 복사해 카카오톡으로 보내 주세요.</DialogDescription>
      <p className="py-2 text-center text-4xl font-extrabold tracking-[0.2em]">{invite.code}</p>
      <p className="border border-border bg-canvas p-3 text-caption font-normal break-all whitespace-pre-line">
        {inviteMessage(name, invite)}
      </p>
      <Button size="lg" onClick={() => copyInvite(name, invite)}>
        초대 문구 복사하기
      </Button>
      {onAnother && (
        <Button variant="outline" onClick={onAnother}>
          한 명 더 초대하기
        </Button>
      )}
      <DialogClose render={<Button variant="outline" />}>닫기</DialogClose>
    </>
  )
}
