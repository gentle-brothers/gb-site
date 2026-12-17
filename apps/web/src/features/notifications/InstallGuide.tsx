import { ShareIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'

const STEPS = [
  { title: 'Safari에서 열어 주세요', note: '카카오톡 안에서 열었다면 메뉴에서 "Safari로 열기"를 눌러요.' },
  {
    title: (
      <>
        공유 버튼 <ShareIcon aria-hidden className="inline size-4 align-text-bottom" /> 누르기
      </>
    ),
    note: '화면 아래 가운데에 있어요.',
  },
  { title: '"홈 화면에 추가" 누르기', note: '목록을 아래로 내리면 보여요.' },
  { title: '추가된 아이콘으로 열고 알림 켜기', note: '처음 한 번은 다시 로그인해야 할 수 있어요.' },
]

/** 아이폰에서 홈 화면에 추가하는 방법 (ME-02) */
export function InstallGuide({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="content-start rounded-none max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:max-h-[85dvh] max-md:max-w-full max-md:translate-x-0 max-md:translate-y-0">
        <DialogTitle>홈 화면에 추가하기</DialogTitle>
        <ol>
          {STEPS.map((step, index) => (
            <li key={index} className="flex gap-3 border-t border-border py-3">
              <span className="flex size-7 shrink-0 items-center justify-center bg-primary text-label font-bold text-primary-foreground">
                {index + 1}
              </span>
              <span className="flex flex-col">
                <b className="text-body">{step.title}</b>
                <span className="text-caption text-muted-foreground">{step.note}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="text-caption text-muted-foreground">iOS 16.4 이상에서 알림을 받을 수 있어요.</p>
        <Button className="w-full" onClick={onClose}>
          확인
        </Button>
      </DialogContent>
    </Dialog>
  )
}
