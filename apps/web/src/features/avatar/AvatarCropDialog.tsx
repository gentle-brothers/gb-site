import { useState } from 'react'
import Cropper from 'react-easy-crop'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Slider } from '@/components/ui/slider'
import { toast } from '@/components/ui/toast'
import { cropAvatar, type CropArea } from './crop'
import { useUploadAvatar } from './hooks'

/** 고른 사진을 동그라미 안에서 끌어 맞추고 확대한 뒤 저장한다. */
export function AvatarCropDialog({ src, onClose }: { src: string | null; onClose: () => void }) {
  return (
    <Dialog open={src !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className="gap-4">
        {src && <CropBody key={src} src={src} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function CropBody({ src, onClose }: { src: string; onClose: () => void }) {
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [area, setArea] = useState<CropArea | null>(null)
  const upload = useUploadAvatar()

  const save = async () => {
    if (!area) return
    try {
      await upload.mutateAsync(await cropAvatar(src, area))
      onClose()
    } catch {
      toast.add({ title: '사진을 저장하지 못했어요. 다시 시도해 주세요.', priority: 'high' })
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>사진 맞추기</DialogTitle>
        <DialogDescription>끌어서 위치를 맞추고, 아래 막대로 크기를 바꿔요.</DialogDescription>
      </DialogHeader>
      <div className="relative h-72 bg-foreground">
        <Cropper
          image={src}
          crop={crop}
          zoom={zoom}
          aspect={1}
          cropShape="round"
          showGrid={false}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={(_, pixels) => setArea(pixels)}
        />
      </div>
      <div className="flex items-center gap-3 text-caption text-muted-foreground">
        <span>작게</span>
        <Slider aria-label="크기" min={1} max={3} step={0.05} value={zoom} onValueChange={(v) => setZoom(Array.isArray(v) ? v[0] : v)} />
        <span>크게</span>
      </div>
      <DialogFooter className="flex-row gap-2">
        <Button variant="outline" className="h-11 flex-1" onClick={onClose} disabled={upload.isPending}>
          취소
        </Button>
        <Button className="h-11 flex-1" onClick={() => void save()} disabled={!area || upload.isPending}>
          {upload.isPending ? '저장하는 중' : '저장하기'}
        </Button>
      </DialogFooter>
    </>
  )
}
