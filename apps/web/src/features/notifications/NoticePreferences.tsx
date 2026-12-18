import { usePush } from './hooks'
import { PreferenceSwitches } from './PreferenceSwitches'

/** 내 정보의 "받을 알림" (ME-01). 일정과 출석 알림은 끌 수 없고 공지와 소식만 고른다. */
export function NoticePreferences() {
  const push = usePush()
  const deviceOn = push.data?.state === 'on'
  return (
    <section className="flex flex-col gap-3 border border-border bg-card p-4">
      <h2 className="text-body font-bold">받을 알림</h2>
      <p className="text-label font-normal text-muted-foreground">
        일정과 출석 알림은 항상 받아요. 공지와 소식만 고를 수 있어요.
      </p>
      {!deviceOn && push.data && (
        <p className="text-caption text-muted-foreground">이 기기의 알림을 켜야 아래 설정이 적용돼요. 설정은 계정에 저장돼요.</p>
      )}
      <div className={deviceOn || !push.data ? undefined : 'opacity-60'}>
        <PreferenceSwitches idPrefix="me" />
      </div>
    </section>
  )
}
