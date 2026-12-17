import type { AttendanceTally } from '@gentle-brothers/shared'

/** 출석률(%). 대상 모임이 없으면 null */
export const rate = ({ attended, total }: AttendanceTally) => (total ? Math.round((attended / total) * 100) : null)

function Figure({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="flex flex-1 flex-col gap-0.5">
      <span className="text-caption text-muted-foreground">{label}</span>
      <span className="text-title">{value}</span>
      <span className="text-caption text-muted-foreground">{note}</span>
    </div>
  )
}

/** 출석 점수와 출석률 두 칸 */
export function Figures({ tally }: { tally: AttendanceTally }) {
  const percent = rate(tally)
  return (
    <div className="flex gap-4">
      <Figure label="출석 점수" value={tally.score.toFixed(1)} note="점" />
      <Figure
        label="출석률"
        value={percent === null ? '-' : `${percent}%`}
        note={tally.total ? `${tally.total}번 중 ${tally.attended}번` : '대상 모임이 없어요'}
      />
    </div>
  )
}
