import { PIECE_HALVES, type EventFormOptions } from '@gentle-brothers/shared'
import { Checkbox } from '@/components/ui/checkbox'
import { FieldError } from '@/components/ui/field'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { FormCard } from '@/features/registration/FormCard'

export interface Music {
  runThrough: boolean
  pieceIds: string[]
}

type Concert = NonNullable<EventFormOptions['concert']>

/** 런쓰루(공연의 전체 곡)와 곡 골라서 중 고르는 부분. 곡은 1부와 2부로 나눠 보여 준다. */
export function PieceChoice({
  concert,
  value,
  onChange,
}: {
  concert: Concert
  value: Music
  onChange: (next: Music) => void
}) {
  const { runThrough, pieceIds } = value
  return (
    <>
      <ToggleGroup
        variant="outline"
        spacing={2}
        aria-label="연습곡 범위"
        className="grid w-full grid-cols-2"
        value={[runThrough ? 'all' : 'pick']}
        onValueChange={(next) => next[0] && onChange({ runThrough: next[0] === 'all', pieceIds })}
      >
        <ToggleGroupItem value="all">런쓰루 (전체 곡)</ToggleGroupItem>
        <ToggleGroupItem value="pick">곡 골라서</ToggleGroupItem>
      </ToggleGroup>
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
              <div key={half} role="group" aria-label={`${half}부`} className="flex flex-col gap-1.5">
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
    </>
  )
}

/** 연습곡 카드 */
export function PiecePicker({
  concert,
  value,
  onChange,
  error,
}: {
  concert: EventFormOptions['concert']
  value: Music
  onChange: (next: Music) => void
  error?: string
}) {
  return (
    <FormCard title="연습곡">
      {concert ? (
        <>
          <p className="text-caption text-muted-foreground">
            공연: <b className="text-foreground">{concert.name}</b>
          </p>
          <PieceChoice concert={concert} value={value} onChange={onChange} />
          {error && <FieldError>{error}</FieldError>}
        </>
      ) : (
        <p className="text-label font-normal text-muted-foreground">
          준비 중인 공연이 없어요. 운영진이 공연 곡 관리에서 등록하면 고를 수 있어요.
        </p>
      )}
    </FormCard>
  )
}
