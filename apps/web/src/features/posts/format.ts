import type { PostSummaryDto } from '@gentle-brothers/shared'

export const KIND_LABEL = { NOTICE: '공지', NEWS: '소식' } as const

const dayFormat = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' })
const timeFormat = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false,
})
const dateKey = (d: Date) => dayFormat.format(d)

/** 오늘은 시각, 어제는 "어제", 그 밖은 월 일 */
export function postDate(iso: string, now = new Date()) {
  const date = new Date(iso)
  if (dateKey(date) === dateKey(now)) return `오늘 ${timeFormat.format(date)}`
  if (dateKey(date) === dateKey(new Date(now.getTime() - 86_400_000))) return '어제'
  return dayFormat.format(date)
}

export const postDateTime = (iso: string) => `${dayFormat.format(new Date(iso))} ${timeFormat.format(new Date(iso))}`

/** 대상이 전체가 아니면 파트 이름을 줄여 보인다 */
export function targetLabel(post: Pick<PostSummaryDto, 'targetScope' | 'targetParts'>) {
  if (post.targetScope === 'ALL') return null
  const names = post.targetParts.map((p) => p.name)
  return names.length <= 2 ? names.join(', ') : `${names[0]} 외 ${names.length - 1}개 파트`
}
