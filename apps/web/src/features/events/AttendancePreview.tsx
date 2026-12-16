import type { EventFormOptions } from '@gentle-brothers/shared'
import { FormCard } from '@/features/registration/FormCard'
import type { Schedule } from './schedule'
import { attendanceRows } from './segmentText'

/** 1부·2부로 나눈 연습에서 누가 몇 시 기준으로 판정되는지 저장 전에 보여 준다. */
export function AttendancePreview({
  options,
  schedule,
  targetPartIds,
}: {
  options: EventFormOptions
  schedule: Schedule
  targetPartIds: string[]
}) {
  return (
    <FormCard title="파트별 출석 기준">
      <ul className="border border-border bg-muted">
        {attendanceRows(options, schedule, targetPartIds).map((row) => (
          <li key={row.time} className="flex justify-between gap-3 border-b border-border px-3 py-2.5 last:border-b-0">
            <span className="text-label font-normal">{row.label}</span>
            <b className="text-label whitespace-nowrap">{row.time}</b>
          </li>
        ))}
      </ul>
      <p className="text-caption text-muted-foreground">
        이 시각을 기준으로 지각과 조퇴를 판정해요. 지각과 조퇴 기준(분)은 출석 규칙을 따라요.
      </p>
    </FormCard>
  )
}
