import { useState } from 'react'
import { XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useEnablePush, usePush } from './hooks'
import { InstallGuide } from './InstallGuide'

const DISMISSED = 'gb-push-prompt-dismissed'

function read() {
  try {
    return localStorage.getItem(DISMISSED) !== null
  } catch {
    return false
  }
}

/** 알림을 켜 달라는 안내. 켤 수 있는데 꺼져 있을 때만 나온다. */
export function NotificationPrompt({
  title,
  description,
  dismissible = false,
}: {
  title: string
  description: string
  /** 닫으면 이 기기에서 다시 나오지 않는다. */
  dismissible?: boolean
}) {
  const push = usePush()
  const enable = useEnablePush()
  const [dismissed, setDismissed] = useState(() => dismissible && read())
  const [guide, setGuide] = useState(false)
  const state = push.data?.state
  if (dismissed || (state !== 'off' && state !== 'ios-install')) return null

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISSED, '1')
    } catch {
      // 저장하지 못하면 이번만 닫는다.
    }
    setDismissed(true)
  }

  return (
    <section className="flex flex-col gap-2.5 border border-l-4 border-highlight bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-body font-bold">{title}</h2>
        {dismissible && (
          <Button variant="ghost" size="icon" aria-label="닫기" className="-my-2 -mr-2" onClick={dismiss}>
            <XIcon />
          </Button>
        )}
      </div>
      <p className="text-label font-normal text-muted-foreground">
        {state === 'ios-install' ? '아이폰은 홈 화면에 추가해야 알림을 받을 수 있어요.' : description}
      </p>
      {state === 'ios-install' ? (
        <Button onClick={() => setGuide(true)}>추가하는 방법 보기</Button>
      ) : (
        <Button disabled={enable.isPending} onClick={() => enable.mutate(push.data!.publicKey!)}>
          알림 켜기
        </Button>
      )}
      {guide && <InstallGuide onClose={() => setGuide(false)} />}
    </section>
  )
}
