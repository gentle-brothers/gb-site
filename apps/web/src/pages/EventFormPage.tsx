import { useLocation, useNavigate, useParams } from 'react-router'
import type { EventDto } from '@gentle-brothers/shared'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { isStaffRole } from '@/app/navItems'
import { useMe } from '@/features/auth/hooks'
import { EventForm } from '@/features/events/EventForm'
import { useEvent, useEventFormOptions } from '@/features/events/hooks'
import { ManageEvent } from '@/features/events/ManageEvent'
import { cn } from '@/lib/utils'

/** 일정 만들기(`/schedule/new`)와 수정(`/schedule/:id/edit`). 권한은 api가 다시 검사한다. */
export function EventFormPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const template = (location.state as { template?: EventDto } | null)?.template ?? null
  const { data: me } = useMe()
  const options = useEventFormOptions()
  const event = useEvent(id)

  const wide = isStaffRole(me?.role)
  const loaded = options.data && (!id || event.data)
  const allowed = id
    ? event.data?.canManage
    : options.data && (options.data.canCreateAll || options.data.canCreateParts)

  return (
    <div className={cn('mx-auto w-full', wide ? 'max-w-5xl' : 'max-w-xl')}>
      <PageHeader
        title={id ? '일정 수정' : '일정 만들기'}
        description={id ? '바꾼 내용은 저장해야 반영돼요.' : options.data?.canCreateAll === false ? '파트 연습 일정을 올려요.' : '연습, 공연, MT 일정을 올려요.'}
        action={
          loaded && allowed ? (
            <div className="hidden md:block">
              <Button type="submit" form="event-form">
                {id ? '저장하기' : '일정 만들기'}
              </Button>
            </div>
          ) : undefined
        }
      />
      <div className="flex flex-col gap-4 px-5 pb-10 md:px-0">
        <Button variant="ghost" className="self-start" onClick={() => navigate(id ? `/schedule/${id}` : '/schedule')}>
          {id ? '← 상세로' : '← 일정으로'}
        </Button>
        {(options.isError || event.isError) && (
          <p role="alert" className="text-label text-destructive">일정을 불러올 수 없어요. 권한이 없거나 없는 일정이에요.</p>
        )}
        {!options.isError && !event.isError && !loaded && (
          <p className="text-label text-muted-foreground">불러오는 중이에요</p>
        )}
        {loaded && !allowed && (
          <p role="alert" className="text-label text-destructive">{id ? '이 일정을 고칠 권한이 없어요.' : '일정을 만들 권한이 없어요.'}</p>
        )}
        {loaded && allowed && (
          <>
            <EventForm
              key={id ?? location.key}
              event={id ? event.data! : null}
              template={template}
              options={options.data!}
              wide={wide}
              onCreated={() => navigate('/schedule', { state: { notice: '일정을 만들었어요.' } })}
              // 뒤로 가기로 저장한 폼에 돌아오지 않게 바꿔 끼운다.
              onUpdated={() => navigate(`/schedule/${id}`, { replace: true })}
              onBulk={id ? undefined : (preset) => navigate('/schedule/bulk', { state: { preset } })}
            />
            {id && event.data && (
              <ManageEvent
                event={event.data}
                onDeleted={() => navigate('/schedule', { state: { notice: '일정을 삭제했어요.' } })}
                onDuplicate={() => navigate('/schedule/new', { state: { template: event.data } })}
              />
            )}
          </>
        )}
      </div>
    </div>
  )
}
