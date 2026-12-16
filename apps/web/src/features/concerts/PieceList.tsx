import { useState, type FormEvent } from 'react'
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  PIECE_HALVES,
  pieceInputSchema,
  type ConcertDto,
  type PieceDto,
  type PieceHalf,
} from '@gentle-brothers/shared'
import { GripVerticalIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { FormCard } from '@/features/registration/FormCard'
import { cn } from '@/lib/utils'
import { errorText } from './errorText'
import { useRemovePiece, useReorderPieces, useSavePiece } from './hooks'

/** 곡 추가와 수정에 같이 쓰는 입력. piece가 있으면 수정이다. */
function PieceForm({
  concertId,
  piece,
  onDone,
}: {
  concertId: string
  piece?: PieceDto
  onDone?: () => void
}) {
  const save = useSavePiece(concertId)
  const remove = useRemovePiece(concertId)
  const [title, setTitle] = useState(piece?.title ?? '')
  const [composer, setComposer] = useState(piece?.composer ?? '')
  const [half, setHalf] = useState<PieceHalf>(piece?.half ?? 1)
  const [error, setError] = useState('')
  const suffix = piece?.id ?? 'new'

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const parsed = pieceInputSchema.safeParse({ title, composer, half })
    if (!parsed.success) return setError(parsed.error.issues[0]!.message)
    setError('')
    save.mutate(
      { ...parsed.data, pieceId: piece?.id },
      {
        onSuccess: () => {
          if (onDone) return onDone()
          setTitle('')
          setComposer('')
        },
        onError: (e) => setError(errorText(e)),
      },
    )
  }

  return (
    <form noValidate onSubmit={submit} className="flex w-full flex-col gap-3">
      <Field>
        <FieldLabel>몇 부</FieldLabel>
        <ToggleGroup
          variant="outline"
          spacing={2}
          aria-label="몇 부"
          className="grid w-full grid-cols-2"
          value={[String(half)]}
          onValueChange={(value) => value[0] && setHalf(Number(value[0]) as PieceHalf)}
        >
          {PIECE_HALVES.map((h) => (
            <ToggleGroupItem key={h} value={String(h)}>
              {h}부
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      <Field>
        <FieldLabel htmlFor={`piece-title-${suffix}`}>곡 이름</FieldLabel>
        <Input
          id={`piece-title-${suffix}`}
          className="h-11"
          value={title}
          placeholder="예: 교향곡 9번"
          onChange={(e) => setTitle(e.target.value)}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`piece-composer-${suffix}`}>
          작곡가<span className="font-normal text-muted-foreground">(선택)</span>
        </FieldLabel>
        <Input
          id={`piece-composer-${suffix}`}
          className="h-11"
          value={composer}
          placeholder="예: 드보르자크"
          onChange={(e) => setComposer(e.target.value)}
        />
      </Field>
      {error && <FieldError>{error}</FieldError>}
      {piece ? (
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={save.isPending}>
            저장하기
          </Button>
          <Button type="button" variant="outline" onClick={onDone}>
            닫기
          </Button>
          <Button
            type="button"
            variant="outline"
            className="ml-auto border-destructive text-destructive"
            disabled={remove.isPending}
            onClick={() => remove.mutate(piece.id, { onError: (e) => setError(errorText(e)) })}
          >
            삭제하기
          </Button>
        </div>
      ) : (
        <Button type="submit" variant="outline" size="lg" disabled={save.isPending}>
          곡 추가하기
        </Button>
      )}
    </form>
  )
}

/** 1부와 2부 사이의 경계. 이 줄 아래가 2부다. */
const DIVIDER = 'half-2'

function HalfTitle({ half, count }: { half: PieceHalf; count: number }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-label font-bold text-highlight-text">{half}부</h3>
      {count === 0 && (
        <p className="border border-dashed border-border px-3 py-2 text-caption text-muted-foreground">
          {half}부 곡이 없어요.
        </p>
      )}
    </div>
  )
}

/** 1부 곡이 끌려오면 2부 제목이 밀려난다. 자신은 끌 수 없다. */
function Divider({ count }: { count: number }) {
  const { setNodeRef, transform, transition } = useSortable({
    id: DIVIDER,
    disabled: { draggable: true },
  })
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className="pt-2">
      <HalfTitle half={2} count={count} />
    </li>
  )
}

function PieceItem({ concertId, piece }: { concertId: string; piece: PieceDto }) {
  const [editing, setEditing] = useState(false)
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: piece.id, disabled: editing })

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        'flex items-center gap-2 border border-border bg-card p-2',
        isDragging && 'relative z-10 border-highlight',
      )}
    >
      {editing ? (
        <PieceForm concertId={concertId} piece={piece} onDone={() => setEditing(false)} />
      ) : (
        <>
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`${piece.title} 순서 바꾸기`}
            // 손잡이를 끄는 동안 화면이 스크롤되지 않게 한다.
            className="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground active:cursor-grabbing"
          >
            <GripVerticalIcon aria-hidden className="size-5" />
          </button>
          <button
            type="button"
            aria-label={`${piece.title} 고치기`}
            onClick={() => setEditing(true)}
            className="flex min-h-11 min-w-0 flex-1 flex-col justify-center text-left"
          >
            <span className="text-label font-bold">{piece.title}</span>
            {piece.composer && (
              <span className="text-caption text-muted-foreground">{piece.composer}</span>
            )}
          </button>
        </>
      )}
    </li>
  )
}

/** 공연의 곡(1부, 2부). 추가, 순서, 삭제는 바로 저장한다. */
export function PieceList({ concert }: { concert: ConcertDto }) {
  const reorder = useReorderPieces(concert.id)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const { pieces } = concert
  const first = pieces.filter((piece) => piece.half === 1)
  const second = pieces.filter((piece) => piece.half === 2)
  const ids = [...first.map((p) => p.id), DIVIDER, ...second.map((p) => p.id)]

  const nameOf = (id: string | number) =>
    id === DIVIDER ? '2부 시작' : (pieces.find((p) => p.id === id)?.title ?? '곡')

  const drop = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const next = arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))
    const boundary = next.indexOf(DIVIDER)
    reorder.mutate(
      next.flatMap((id, index) =>
        id === DIVIDER ? [] : [{ id, half: index < boundary ? (1 as const) : (2 as const) }],
      ),
    )
  }

  return (
    <FormCard title="곡" note={`${pieces.length}곡`}>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={drop}
        accessibility={{
          screenReaderInstructions: {
            draggable: '스페이스를 눌러 곡을 잡고, 위아래 화살표로 옮긴 뒤 스페이스를 눌러 놓아요. 취소는 Esc.',
          },
          announcements: {
            onDragStart: ({ active }) => `${nameOf(active.id)} 잡음`,
            onDragOver: ({ active, over }) =>
              over ? `${nameOf(active.id)}, ${nameOf(over.id)} 자리` : undefined,
            onDragEnd: ({ active }) => `${nameOf(active.id)} 놓음`,
            onDragCancel: ({ active }) => `${nameOf(active.id)} 옮기기 취소`,
          },
        }}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <HalfTitle half={1} count={first.length} />
          <ul className="-mt-3 flex flex-col gap-2">
            {first.map((piece) => (
              <PieceItem key={piece.id} concertId={concert.id} piece={piece} />
            ))}
            <Divider count={second.length} />
            {second.map((piece) => (
              <PieceItem key={piece.id} concertId={concert.id} piece={piece} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      {reorder.isError && (
        <p role="alert" className="text-label text-destructive">{errorText(reorder.error)}</p>
      )}
      <p className="text-caption text-muted-foreground">
        손잡이를 끌어 순서를 바꾸거나 1부와 2부를 옮겨요. 곡을 누르면 고쳐요. 일정에서 고른 곡은 지울 수 없어요.
      </p>
      <div className="border-t border-border pt-3">
        <PieceForm concertId={concert.id} />
      </div>
    </FormCard>
  )
}
