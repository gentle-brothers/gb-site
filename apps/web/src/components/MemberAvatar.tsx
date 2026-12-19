import { useState } from 'react'
import { avatarLargeUrl } from '@gentle-brothers/shared'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

const SIZE = {
  sm: 'size-7 text-caption',
  md: 'size-8 text-label',
  lg: 'size-12 text-heading',
  xl: 'size-20 text-title',
} as const

/**
 * 단원 프로필 사진. 둥근 작은 사진으로 보이고, 사진이 없으면 이름 첫 글자를 보인다.
 * viewable이면 누르면 큰 사진을 크게 볼 수 있다(사진이 있을 때만).
 */
export function MemberAvatar({
  name,
  url,
  size = 'md',
  viewable = false,
  className,
}: {
  name: string
  url: string | null | undefined
  size?: keyof typeof SIZE
  viewable?: boolean
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const avatar = (
    <Avatar className={cn(SIZE[size], className)}>
      {url && <AvatarImage src={url} alt="" loading="lazy" />}
      <AvatarFallback aria-hidden className="font-bold">{name.slice(0, 1)}</AvatarFallback>
    </Avatar>
  )
  if (!viewable || !url) return avatar
  return (
    <>
      <button
        type="button"
        aria-label={`${name} 프로필 사진 크게 보기`}
        onClick={() => setOpen(true)}
        className="shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {avatar}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-fit max-w-[calc(100%-2rem)] gap-3 bg-popover p-3 sm:max-w-fit">
          <DialogTitle className="sr-only">{name} 프로필 사진</DialogTitle>
          <DialogDescription className="sr-only">큰 사진을 보고 있어요.</DialogDescription>
          <img src={avatarLargeUrl(url)} alt={`${name} 프로필 사진`} className="max-h-[70dvh] w-full max-w-[min(32rem,100%)] object-contain" />
          <p className="text-center text-label font-semibold">{name}</p>
        </DialogContent>
      </Dialog>
    </>
  )
}
