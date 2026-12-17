import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useDisablePush, useEnablePush, usePush, useTestPush } from './hooks'
import { InstallGuide } from './InstallGuide'
import type { PushState } from './push'

const VIEW: Record<PushState, { badge: string; tone: string; description: string }> = {
  on: { badge: '켜짐', tone: 'border-status-present text-status-present', description: '이 기기에서 알림을 받고 있어요.' },
  off: { badge: '꺼짐', tone: 'border-muted-foreground text-muted-foreground', description: '투표, 연습 시작, 출석 알림을 이 기기에서 받아요.' },
  'ios-install': { badge: '꺼짐', tone: 'border-muted-foreground text-muted-foreground', description: '아이폰은 홈 화면에 추가해야 알림을 받을 수 있어요.' },
  denied: { badge: '차단됨', tone: 'border-destructive text-destructive', description: '알림이 차단돼 있어요. 휴대폰 설정에서 젠틀브라더스의 알림을 허용한 뒤 다시 열어 주세요.' },
  unsupported: { badge: '사용 불가', tone: 'border-muted-foreground text-muted-foreground', description: '이 브라우저는 알림을 받을 수 없어요. Safari나 Chrome에서 열어 주세요.' },
  unconfigured: { badge: '사용 불가', tone: 'border-muted-foreground text-muted-foreground', description: '알림은 아직 준비하고 있어요.' },
}

/** 내 정보의 알림 설정 (ME-01) */
export function NotificationSettings() {
  const push = usePush()
  const enable = useEnablePush()
  const disable = useDisablePush()
  const test = useTestPush()
  const [guide, setGuide] = useState(false)
  const view = push.data && VIEW[push.data.state]

  return (
    <section className="flex flex-col gap-3 border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-body font-bold">알림</h2>
        {view && <span className={cn('border px-1.5 text-caption font-bold', view.tone)}>{view.badge}</span>}
      </div>
      {push.isError && <p className="text-label font-normal text-destructive">알림 상태를 확인하지 못했어요.</p>}
      {view && <p className="text-label font-normal text-muted-foreground">{view.description}</p>}
      {push.data?.state === 'off' && (
        <Button disabled={enable.isPending} onClick={() => enable.mutate(push.data!.publicKey!)}>
          알림 켜기
        </Button>
      )}
      {push.data?.state === 'ios-install' && (
        <Button variant="outline" onClick={() => setGuide(true)}>
          추가하는 방법 보기
        </Button>
      )}
      {push.data?.state === 'on' && (
        <>
          <Button variant="outline" disabled={test.isPending} onClick={() => test.mutate()}>
            테스트 알림 보내기
          </Button>
          <Button variant="outline" disabled={disable.isPending} onClick={() => disable.mutate()}>
            알림 끄기
          </Button>
        </>
      )}
      {guide && <InstallGuide onClose={() => setGuide(false)} />}
    </section>
  )
}
