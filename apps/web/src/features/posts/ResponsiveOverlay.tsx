import type { ReactElement, ReactNode } from 'react'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useMediaQuery } from '@/lib/useMediaQuery'

/**
 * 버튼에서 여는 작은 창. 웹은 버튼 옆 Popover, 휴대폰은 아래에서 올라오는 시트로 연다.
 * floating은 창 위에 떠 있는 보조 표시(선택한 이모지 등)다. 시트에서는 어두운 배경 위라 따로 받는다.
 */
export function ResponsiveOverlay({
  open,
  onOpenChange,
  title,
  trigger,
  floating,
  floatingOnDark,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  trigger: ReactElement
  floating?: ReactNode
  floatingOnDark?: ReactNode
  children: ReactNode
}) {
  const wide = useMediaQuery('(min-width: 768px)')
  if (wide) {
    return (
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger render={trigger} />
        <PopoverContent align="start" className="w-[22.5rem] gap-2 p-3">
          <p className="sr-only">{title}</p>
          {floating}
          {children}
        </PopoverContent>
      </Popover>
    )
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={trigger} />
      <DialogContent
        showCloseButton={false}
        className="top-auto bottom-0 left-0 max-w-none translate-x-0 translate-y-0 grid-cols-[minmax(0,1fr)] gap-3 overflow-y-visible rounded-none p-5 sm:max-w-none"
      >
        {floatingOnDark && <div className="absolute bottom-full left-0 px-2 pb-3 empty:hidden">{floatingOnDark}</div>}
        <DialogTitle>{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  )
}
