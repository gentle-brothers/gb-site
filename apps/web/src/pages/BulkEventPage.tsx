import { useLocation, useNavigate } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { isStaffRole } from '@/app/navItems'
import { useMe } from '@/features/auth/hooks'
import { BulkEventForm, type BulkPreset } from '@/features/events/BulkEventForm'
import { useEventFormOptions } from '@/features/events/hooks'
import { cn } from '@/lib/utils'

/** 연습 일괄 등록(`/schedule/bulk`). 권한은 api가 다시 검사한다. */
export function BulkEventPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const preset = (location.state as { preset?: BulkPreset } | null)?.preset
  const { data: me } = useMe()
  const options = useEventFormOptions()
  const wide = isStaffRole(me?.role)
  const allowed = options.data && (options.data.canCreateAll || options.data.canCreateParts)

  return (
    <div className={cn('mx-auto w-full', wide ? 'max-w-5xl' : 'max-w-xl')}>
      <PageHeader title="연습 일괄 등록" description="여러 회차를 한 번에 만들어요." />
      <div className="flex flex-col gap-4 px-5 pb-10 md:px-0">
        <Button variant="ghost" className="self-start" onClick={() => navigate('/schedule/new')}>
          ← 일정 만들기로
        </Button>
        {options.isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
        {(options.isError || (options.data && !allowed)) && (
          <p role="alert" className="text-label text-destructive">일정을 만들 수 없어요. 권한을 확인해 주세요.</p>
        )}
        {allowed && (
          <BulkEventForm
            options={options.data!}
            preset={preset}
            wide={wide}
            onCreated={(count) => navigate('/schedule', { state: { notice: `${count}개 일정을 만들었어요.` } })}
          />
        )}
      </div>
    </div>
  )
}
