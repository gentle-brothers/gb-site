import { PIECE_HALVES, type EventFormOptions } from '@gentle-brothers/shared'
import { Checkbox } from '@/components/ui/checkbox'
import { FieldError } from '@/components/ui/field'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { FormCard } from '@/features/registration/FormCard'

/** 연습곡. 런쓰루(공연의 전체 곡)가 기본이고, 곡을 골라서 연습할 수도 있다. */
export function PiecePicker({
  concert,
  runThrough,
  pieceIds,
  onChange,
  error,
}: {
  concert: EventFormOptions['concert']
  runThrough: boolean
  pieceIds: string[]
  onChange: (next: { runThrough: boolean; pieceIds: string[] }) => void
  error?: string
}) {
  if (!concert) {
    return (
      <FormCard title="연습곡">
        <p className="text-label font-normal text-muted-foreground">
          준비 중인 공연이 없어요. 운영진이 공연 곡 관리에서 등록하면 고를 수 있어요.
        </p>
      </FormCard>
    )
  }

  return (
    <FormCard title="연습곡">
      <ToggleGroup
        variant="outline"
        spacing={2}
        aria-label="연습곡 범위"
        className="grid w-full grid-cols-2"
        value={[runThrough ? 'all' : 'pick']}
        onValueChange={(value) => value[0] && onChange({ runThrough: value[0] === 'all', pieceIds })}
      >
        <ToggleGroupItem value="all">런쓰루 (전체 곡)</ToggleGroupItem>
        <ToggleGroupItem value="pick">곡 골라서</ToggleGroupItem>
      </ToggleGroup>
      <p className="text-caption text-muted-foreground">
        공연: <b className="text-foreground">{concert.name}</b>
      </p>
      {runThrough ? (
        <p className="text-caption text-muted-foreground">
          이 공연의 {concert.pieces.length}곡을 모두 연습해요.
        </p>
      ) : (
        <>
          {PIECE_HALVES.map((half) => {
            const pieces = concert.pieces.filter((piece) => piece.half === half)
            if (pieces.length === 0) return null
            return (
              <div key={half} className="flex flex-col gap-1.5">
                <span className="text-caption font-semibold text-highlight-text">{half}부</span>
              <ul className="flex flex-col border border-border">
                {pieces.map((piece) => (
                  <li key={piece.id} className="border-b border-border last:border-b-0">
                    <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-1.5">
                      <Checkbox
                        checked={pieceIds.includes(piece.id)}
                        onCheckedChange={(checked) =>
                          onChange({
                            runThrough,
                            pieceIds: checked
                              ? [...pieceIds, piece.id]
                              : pieceIds.filter((id) => id !== piece.id),
                          })
                        }
                      />
                      <span className="text-label font-normal">
                        {piece.composer ? `${piece.composer} · ${piece.title}` : piece.title}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              </div>
            )
          })}
          <p className="text-caption text-muted-foreground" aria-live="polite">
            {pieceIds.length}곡 선택
          </p>
        </>
      )}
      {error && <FieldError>{error}</FieldError>}
    </FormCard>
  )
}
