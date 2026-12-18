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
import type { EventFormOptions, PieceDto } from '@gentle-brothers/shared'
import { GripVerticalIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Music } from './schedule'

type Concert = NonNullable<EventFormOptions['concert']>

const label = (piece: PieceDto) => (
  <>
    {piece.title}
    <span className="font-normal text-muted-foreground"> · {piece.half}부곡</span>
  </>
)

function Chosen({ piece, index, onRemove }: { piece: PieceDto; index: number; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: piece.id })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        'flex items-center border-b border-border bg-card last:border-b-0',
        isDragging && 'relative z-10 border-y border-highlight',
      )}
    >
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
      <span className="w-4 shrink-0 text-caption text-muted-foreground">{index + 1}</span>
      <span className="min-w-0 flex-1 py-2 pl-2 text-label">{label(piece)}</span>
      <Button type="button" variant="ghost" size="icon" aria-label={`${piece.title} 빼기`} onClick={onRemove}>
        <XIcon aria-hidden />
      </Button>
    </li>
  )
}

/**
 * 연습곡 고르기. 등록된 곡에서 담으면 선택한 곡에 쌓이고, 손잡이를 끌어 순서를 바꾼다.
 * 런쓰루였던 일정은 공연의 전체 곡이 담긴 것으로 보여 주고, 고치면 곡 목록으로 저장한다.
 */
export function PieceChoice({
  concert,
  value,
  onChange,
}: {
  concert: Concert
  value: Music
  onChange: (next: Music) => void
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const { pieces } = concert
  const ids = value.runThrough ? pieces.map((p) => p.id) : value.pieceIds.filter((id) => pieces.some((p) => p.id === id))
  const chosen = ids.flatMap((id) => pieces.find((p) => p.id === id) ?? [])
  const set = (next: string[]) => onChange({ runThrough: false, pieceIds: next })

  const drop = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    set(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))))
  }

  return (
    <div className="@container">
      <div className="grid gap-4 @lg:grid-cols-2 @lg:items-start">
        <div role="group" aria-label="등록된 곡" className="flex flex-col gap-1.5">
          <div className="flex min-h-9 items-center justify-between">
            <span className="text-caption font-semibold text-highlight-text">등록된 곡 {pieces.length}곡</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => set([...ids, ...pieces.map((p) => p.id).filter((id) => !ids.includes(id))])}
            >
              전체 담기
            </Button>
          </div>
          <ul className="border border-border">
            {pieces.map((piece) => {
              const added = ids.includes(piece.id)
              return (
                <li key={piece.id} className="flex items-center gap-2 border-b border-border py-1 pr-1 pl-3 last:border-b-0">
                  <span className={cn('min-w-0 flex-1 text-label', added && 'text-muted-foreground')}>{label(piece)}</span>
                  <Button
                    type="button"
                    variant={added ? 'outline' : 'default'}
                    className="min-w-15"
                    disabled={added}
                    aria-label={`${piece.title} ${added ? '담음' : '담기'}`}
                    onClick={() => set([...ids, piece.id])}
                  >
                    {added ? '담음' : '담기'}
                  </Button>
                </li>
              )
            })}
          </ul>
        </div>
        <div role="group" aria-label="선택한 곡" className="flex flex-col gap-1.5">
          <div className="flex min-h-9 items-center gap-2">
            <span className="text-caption font-semibold text-highlight-text" aria-live="polite">
              선택한 곡 {chosen.length}곡
            </span>
            <span className="text-caption text-muted-foreground">순서대로 연습해요</span>
          </div>
          {chosen.length === 0 ? (
            <p className="border border-dashed border-border px-3 py-5 text-center text-caption text-muted-foreground">
              곡을 담으면 여기에 쌓여요. 담은 순서대로 일정에 보여요.
            </p>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={drop}
              accessibility={{
                screenReaderInstructions: {
                  draggable: '스페이스를 눌러 곡을 잡고, 위아래 화살표로 옮긴 뒤 스페이스를 눌러 놓아요. 취소는 Esc.',
                },
              }}
            >
              <SortableContext items={ids} strategy={verticalListSortingStrategy}>
                <ol className="border border-border">
                  {chosen.map((piece, index) => (
                    <Chosen key={piece.id} piece={piece} index={index} onRemove={() => set(ids.filter((id) => id !== piece.id))} />
                  ))}
                </ol>
              </SortableContext>
            </DndContext>
          )}
        </div>
      </div>
    </div>
  )
}
