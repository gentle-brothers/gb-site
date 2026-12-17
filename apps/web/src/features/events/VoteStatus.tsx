import { useState } from 'react'
import type { EventDetailDto, VoteResponse, VoteRoster } from '@gentle-brothers/shared'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { FormCard } from '@/features/registration/FormCard'
import { cn } from '@/lib/utils'
import { useVoteRoster } from './hooks'
import { VoteNudge } from './VoteNudge'
import { attending, bySection } from './roster'

const NAME = 'border border-border bg-card px-2 py-0.5 text-caption'

/** 파트 한 줄. 막대는 참석 / 대상 인원이고, 펼치면 악기별 참석자가 나온다. */
function SectionRow({ section }: { section: ReturnType<typeof bySection<VoteRoster['members'][number]>>[number] }) {
  const [open, setOpen] = useState(false)
  const count = attending(section.members).length
  const Chevron = open ? ChevronUp : ChevronDown
  return (
    <li className="border-t border-border">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-13 w-full items-center gap-3 px-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <span className="w-24 shrink-0 text-label font-bold">{section.name}</span>
        <span className="flex h-2 flex-1 bg-muted">
          <span className="bg-highlight" style={{ width: `${(count / section.members.length) * 100}%` }} />
        </span>
        <span className="w-14 text-right text-caption whitespace-nowrap text-muted-foreground">
          <b className="text-foreground">{count}</b> / {section.members.length}
        </span>
        <Chevron className="size-4" aria-hidden />
      </button>
      {open && (
        <div className="flex flex-col gap-3.5 px-1 pb-4">
          {section.instruments
            .filter((i) => i.members.length > 0)
            .map((instrument) => {
              const names = attending(instrument.members)
              return (
                <div key={instrument.id} className="flex flex-col gap-1.5">
                  <span className="text-caption font-bold text-muted-foreground">
                    {instrument.name} <span className="text-foreground">{names.length}</span> / {instrument.members.length}
                  </span>
                  {names.length === 0 ? (
                    <span className="text-caption text-muted-foreground">참석 없음</span>
                  ) : (
                    <ul className="flex flex-wrap gap-1.5">
                      {names.map((m) => (
                        <li key={m.id} className={NAME}>
                          {m.name}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )
            })}
        </div>
      )}
    </li>
  )
}

/** 응답 하나의 명단. 모바일은 아래에서 올라오는 시트, 넓은 화면은 가운데 창이다. */
function RosterSheet({
  title,
  response,
  roster,
  onClose,
}: {
  title: string
  response: VoteResponse | null
  roster: VoteRoster
  onClose: () => void
}) {
  const sections = bySection({ ...roster, members: roster.members.filter((m) => m.response === response) })
  const total = sections.reduce((sum, s) => sum + s.members.length, 0)
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="content-start rounded-none max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:max-h-[75dvh] max-md:max-w-full max-md:translate-x-0 max-md:translate-y-0">
        <DialogTitle>
          {title} {total}명
        </DialogTitle>
        {total === 0 && <p className="text-label font-normal text-muted-foreground">해당하는 단원이 없어요.</p>}
        {sections.map((section) => (
          <section key={section.name} className="flex flex-col gap-2 border-t border-border pt-3">
            <h3 className="text-label font-bold">
              {section.name} <span className="font-normal text-muted-foreground">{section.members.length}명</span>
            </h3>
            <ul className="flex flex-wrap gap-1.5">
              {section.instruments.flatMap((instrument) =>
                instrument.members.map((m) => (
                  <li key={m.id} className={NAME}>
                    {m.name}
                    {instrument.abbreviation && (
                      <span className="text-muted-foreground">({instrument.abbreviation})</span>
                    )}
                  </li>
                )),
              )}
            </ul>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  )
}

/** 참석 현황. 위의 인원 카드를 누르면 그 응답의 명단이 열린다. */
export function VoteStatus({ event }: { event: EventDetailDto }) {
  const roster = useVoteRoster(event.id)
  const [open, setOpen] = useState<{ title: string; response: VoteResponse | null } | null>(null)
  const cards = [
    { title: '참석', response: 'ATTEND' as const, count: event.votes.attend },
    { title: '불참', response: 'ABSENT' as const, count: event.votes.absent },
    { title: '미정', response: 'UNDECIDED' as const, count: event.votes.undecided },
    { title: '미투표', response: null, count: event.votes.none },
  ]
  return (
    <FormCard title="참석 현황">
      <div className="grid grid-cols-4 gap-1.5">
        {cards.map(({ title, response, count }) => (
          <Button
            key={title}
            type="button"
            variant="outline"
            aria-haspopup="dialog"
            disabled={!roster.data}
            onClick={() => setOpen({ title, response })}
            className={cn('h-auto flex-col gap-0.5 px-1 py-2 md:h-auto', open?.title === title && 'border-primary')}
          >
            <span className="text-caption font-normal">{title}</span>
            <span className="text-heading">{count}</span>
          </Button>
        ))}
      </div>
      {roster.isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
      {roster.isError && (
        <p role="alert" className="text-label text-destructive">명단을 불러오지 못했어요.</p>
      )}
      {roster.data && (
        <>
          <ul>
            {bySection(roster.data).map((section) => (
              <SectionRow key={section.name} section={section} />
            ))}
          </ul>
          <p className="text-caption text-muted-foreground">
            막대는 참석 / 대상 인원이에요. 위 숫자를 누르면 그 응답의 명단이 열려요.
          </p>
        </>
      )}
      <VoteNudge event={event} />
      {open && roster.data && (
        <RosterSheet {...open} roster={roster.data} onClose={() => setOpen(null)} />
      )}
    </FormCard>
  )
}
