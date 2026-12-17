/** 초대 링크로 받은 코드를 로그인하고 돌아올 때까지 같은 탭에 보관한다. */
const KEY = 'gb.inviteCode'

export function stashInviteCode(code: string | null) {
  if (code && /^\d{6}$/.test(code)) sessionStorage.setItem(KEY, code)
}

export const stashedInviteCode = () => sessionStorage.getItem(KEY) ?? ''
export const clearInviteCode = () => sessionStorage.removeItem(KEY)
