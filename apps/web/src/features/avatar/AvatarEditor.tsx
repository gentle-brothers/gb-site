import { useRef, useState } from 'react'
import { CameraIcon } from 'lucide-react'
import { MemberAvatar } from '@/components/MemberAvatar'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { toast } from '@/components/ui/toast'
import { AvatarCropDialog } from './AvatarCropDialog'
import { useRemoveAvatar } from './hooks'

const MAX_PICK_BYTES = 30 * 1024 * 1024

/** 내 정보의 프로필 사진. 사진을 누르면 크게 보고, 카메라 버튼으로 바꾸거나 지운다. */
export function AvatarEditor({ name, url }: { name: string; url: string | null }) {
  const input = useRef<HTMLInputElement>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const remove = useRemoveAvatar()

  const onPick = (file: File | undefined) => {
    if (input.current) input.current.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.add({ title: '사진 파일만 고를 수 있어요.', priority: 'high' })
      return
    }
    if (file.size > MAX_PICK_BYTES) {
      toast.add({ title: '사진이 너무 커요. 더 작은 사진을 골라 주세요.', priority: 'high' })
      return
    }
    setPicked(URL.createObjectURL(file))
  }
  const closeCrop = () => {
    if (picked) URL.revokeObjectURL(picked)
    setPicked(null)
  }

  return (
    <div className="relative shrink-0">
      <MemberAvatar name={name} url={url} size="xl" viewable />
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="프로필 사진 바꾸기"
          className="absolute -right-1 -bottom-1 flex size-8 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CameraIcon aria-hidden className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onClick={() => input.current?.click()}>사진 고르기</DropdownMenuItem>
          {url && (
            <DropdownMenuItem
              className="text-destructive"
              onClick={() => remove.mutate(undefined, { onError: () => toast.add({ title: '사진을 지우지 못했어요.', priority: 'high' }) })}
            >
              사진 지우기
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => onPick(e.target.files?.[0])} />
      <AvatarCropDialog src={picked} onClose={closeCrop} />
    </div>
  )
}
