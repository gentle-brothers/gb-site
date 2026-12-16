import { useId } from 'react'
import type { EventFormOptions } from '@gentle-brothers/shared'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { PieceChoice } from './PieceChoice'
import type { Schedule, ScheduleErrors, Segment } from './schedule'
import { SegmentParts } from './SegmentParts'

function SegmentBox({
  title,
  time,
  segment,
  onChange,
  options,
  concert,
  targetPartIds,
  error,
}: {
  title: string
  time: string
  segment: Segment
  onChange: (next: Segment) => void
  options: EventFormOptions
  concert: EventFormOptions['concert']
  targetPartIds: string[]
  error?: string
}) {
  return (
    <div role="group" aria-label={title} className="flex flex-col gap-2.5 border border-l-3 border-border border-l-highlight p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-body font-bold">{title}</span>
        <span className="text-caption text-muted-foreground">{time}</span>
      </div>
      <span className="text-caption font-semibold text-highlight-text">참석</span>
      <ToggleGroup
        variant="outline"
        spacing={2}
        aria-label={`${title} 참석`}
        className="grid w-full grid-cols-2"
        value={[segment.some ? 'some' : 'all']}
        onValueChange={(next) => next[0] && onChange({ ...segment, some: next[0] === 'some' })}
      >
        <ToggleGroupItem value="all">전체</ToggleGroupItem>
        <ToggleGroupItem value="some">일부 파트</ToggleGroupItem>
      </ToggleGroup>
      {segment.some && (
        <SegmentParts
          options={options}
          targetPartIds={targetPartIds}
          value={segment.partIds}
          onChange={(partIds) => onChange({ ...segment, partIds })}
        />
      )}
      {concert && (
        <>
          <span className="text-caption font-semibold text-highlight-text">연습곡</span>
          <PieceChoice
            concert={concert}
            value={segment}
            onChange={(music) => onChange({ ...segment, ...music })}
          />
        </>
      )}
      {error && <FieldError>{error}</FieldError>}
    </div>
  )
}

/** 연습 구성. 나누지 않으면 연습곡만, 1부·2부로 나누면 부마다 참석 파트와 연습곡을 정한다. */
export function RehearsalStructure({
  value,
  onChange,
  options,
  concert,
  targetPartIds,
  errors,
}: {
  value: Schedule
  onChange: (next: Schedule) => void
  options: EventFormOptions
  concert: EventFormOptions['concert']
  targetPartIds: string[]
  errors: ScheduleErrors
}) {
  const id = useId()
  const segment = { options, concert, targetPartIds }

  return (
    <div className="flex flex-col gap-4">
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <Checkbox checked={value.split} onCheckedChange={(split) => onChange({ ...value, split })} />
        <span className="flex flex-col">
          <span className="text-label font-bold">1부·2부로 나누기</span>
          <span className="text-caption text-muted-foreground">부마다 참석 파트와 연습곡을 정해요.</span>
        </span>
      </label>
      {concert && (
        <p className="text-caption text-muted-foreground">
          공연: <b className="text-foreground">{concert.name}</b>
        </p>
      )}
      {value.split ? (
        <>
          <Field data-invalid={errors.secondStart ? true : undefined}>
            <FieldLabel htmlFor={`${id}-second`}>2부 시작</FieldLabel>
            <Input
              id={`${id}-second`}
              type="time"
              className="h-11"
              value={value.secondStart}
              aria-invalid={errors.secondStart ? true : undefined}
              onChange={(e) => onChange({ ...value, secondStart: e.target.value })}
            />
            {errors.secondStart && <FieldError>{errors.secondStart}</FieldError>}
          </Field>
          <SegmentBox
            {...segment}
            title="1부"
            time={`${value.startTime} ~ ${value.secondStart}`}
            segment={value.first}
            onChange={(first) => onChange({ ...value, first })}
            error={errors.first}
          />
          <SegmentBox
            {...segment}
            title="2부"
            time={`${value.secondStart} ~ ${value.endTime}`}
            segment={value.second}
            onChange={(second) => onChange({ ...value, second })}
            error={errors.second}
          />
        </>
      ) : concert ? (
        <>
          <PieceChoice
            concert={concert}
            value={value.music}
            onChange={(music) => onChange({ ...value, music })}
          />
          {errors.pieceIds && <FieldError>{errors.pieceIds}</FieldError>}
        </>
      ) : (
        <p className="text-label font-normal text-muted-foreground">
          준비 중인 공연이 없어요. 운영진이 공연 곡 관리에서 등록하면 곡을 고를 수 있어요.
        </p>
      )}
    </div>
  )
}
