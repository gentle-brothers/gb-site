import type { InviteDto } from '@gentle-brothers/shared'
import { toast } from '@/components/ui/toast'

const until = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  month: 'long',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

/** 카카오톡에 그대로 붙여 보내는 초대 문구 */
export const inviteMessage = (name: string, invite: InviteDto) =>
  `[젠틀브라더스] ${name}님 초대 코드 ${invite.code}\n아래 링크에서 가입해 주세요. (${until.format(new Date(invite.expiresAt))}까지)\n${window.location.origin}/login?code=${invite.code}`

export function copyInvite(name: string, invite: InviteDto) {
  navigator.clipboard.writeText(inviteMessage(name, invite)).then(
    () => toast.add({ title: `${name}님 초대 문구를 복사했어요` }),
    () => toast.add({ title: '복사하지 못했어요. 다시 눌러 주세요.', priority: 'high' }),
  )
}

export function remaining(expiresAt: string, now = Date.now()) {
  const minutes = Math.max(Math.ceil((new Date(expiresAt).getTime() - now) / 60_000), 0)
  if (minutes >= 48 * 60) return `${Math.floor(minutes / (24 * 60))}일 남음`
  if (minutes >= 60) return `${Math.floor(minutes / 60)}시간 남음`
  return `${minutes}분 남음`
}
