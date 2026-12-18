import { Link, useSearchParams } from 'react-router'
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
import { GripVerticalIcon } from 'lucide-react'
import type { PartGroupMember, PartGroupSummary } from '@gentle-brothers/shared'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { PartGroupForm } from '@/features/part-groups/PartGroupForm'
import { usePartGroups, useReorderPartGroups } from '@/features/part-groups/hooks'
import { useParts } from '@/features/parts/hooks'
import { cn } from '@/lib/utils'

const namesOf = (parts: PartGroupMember[]) =>
  parts.map((part) => (part.isActive ? part.name : `${part.name}(비공개)`)).join(', ')

function GroupItem({
  group,
  open,
  disabled,
  onOpen,
}: {
  group: PartGroupSummary
  open: boolean
  disabled: boolean
  onOpen: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: group.id, disabled })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        'flex items-center gap-1 border bg-card py-3 pr-4',
        open ? 'border-highlight shadow-[inset_3px_0_0_var(--highlight)]' : 'border-border',
        isDragging && 'relative z-10 border-highlight',
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`${group.name} 순서 바꾸기`}
        // 손잡이를 끄는 동안 화면이 스크롤되지 않게 한다.
        className="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground active:cursor-grabbing"
      >
        <GripVerticalIcon aria-hidden className="size-5" />
      </button>
      <button
        type="button"
        aria-current={open ? 'true' : undefined}
        onClick={() => onOpen(group.id)}
        className="flex min-h-11 min-w-0 flex-1 flex-col justify-center text-left"
      >
        <span className="text-body font-bold">{group.name}</span>
        <span className="text-caption font-normal text-muted-foreground">
          {namesOf(group.parts) || '포함한 파트가 없어요'}
        </span>
      </button>
    </li>
  )
}

function CustomList({
  groups,
  openId,
  onOpen,
}: {
  groups: PartGroupSummary[]
  openId: string | null
  onOpen: (id: string) => void
}) {
  const reorder = useReorderPartGroups()

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const nameOf = (id: string | number) => groups.find((group) => group.id === id)?.name ?? '묶음'

  const drop = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const ids = groups.map((group) => group.id)
    reorder.mutate(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))))
  }

  return (
    <>
      {reorder.isError && (
        <p role="alert" className="text-label text-destructive">
          순서를 바꾸지 못했어요. 최신 목록으로 다시 불러왔어요.
        </p>
      )}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={drop}
        accessibility={{
          screenReaderInstructions: {
            draggable: '스페이스를 눌러 묶음을 잡고, 위아래 화살표로 옮긴 뒤 스페이스를 눌러 놓아요. 취소는 Esc.',
          },
          announcements: {
            onDragStart: ({ active }) => `${nameOf(active.id)} 잡음`,
            onDragOver: ({ active, over }) => (over ? `${nameOf(active.id)}, ${nameOf(over.id)} 자리` : undefined),
            onDragEnd: ({ active }) => `${nameOf(active.id)} 놓음`,
            onDragCancel: ({ active }) => `${nameOf(active.id)} 옮기기 취소`,
          },
        }}
      >
        <SortableContext items={groups.map((group) => group.id)} strategy={verticalListSortingStrategy}>
          <ul className="flex flex-col gap-2.5">
            {groups.map((group) => (
              <GroupItem
                key={group.id}
                group={group}
                open={group.id === openId}
                disabled={reorder.isPending}
                onOpen={onOpen}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </>
  )
}

function SectionTitle({ title, note }: { title: string; note: string }) {
  return (
    <div>
      <h2 className="text-body font-bold">{title}</h2>
      <p className="text-caption text-muted-foreground">{note}</p>
    </div>
  )
}

/**
 * 파트 묶음 (ST-09). `?group=new` 또는 `?group=<id>`로 열린 묶음을 URL에 둔다.
 * 모바일은 목록과 폼이 번갈아 나오고, PC는 왼쪽 목록 옆에 폼이 열린다.
 */
export function PartGroupsPage() {
  const groups = usePartGroups()
  const parts = useParts()
  const [params, setParams] = useSearchParams()
  const open = params.get('group')
  const selected = open && open !== 'new' ? groups.data?.custom.find((g) => g.id === open) : undefined
  const showForm = open === 'new' || Boolean(selected)
  const openGroup = (value: string | null) => setParams(value ? { group: value } : {})

  const pending = groups.isPending || parts.isPending
  const failed = groups.isError || parts.isError

  return (
    <div className="mx-auto w-full max-w-5xl">
      <PageHeader
        title="파트 묶음"
        description="일부 파트만 모이는 일정에서 고르는 묶음이에요."
        action={
          <Button onClick={() => openGroup('new')} className="w-full md:w-auto">
            묶음 추가하기
          </Button>
        }
      />
      <div className="px-5 pb-10 md:px-0">
        {pending && !failed && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
        {failed && (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="text-label text-destructive">파트 묶음을 불러오지 못했어요.</p>
            <Button
              variant="outline"
              onClick={() => {
                void groups.refetch()
                void parts.refetch()
              }}
            >
              다시 불러오기
            </Button>
          </div>
        )}
        {groups.data && parts.data && (
          <div className="grid items-start gap-5 md:grid-cols-[5fr_7fr]">
            <div className={cn('flex flex-col gap-6', showForm && 'hidden md:flex')}>
              <section className="flex flex-col gap-2.5">
                <SectionTitle title="직접 만든 묶음" note="악기군과 다르게 묶어서 쓰는 모임용이에요." />
                {groups.data.custom.length === 0 ? (
                  <p className="border border-border bg-card p-4 text-label font-normal text-muted-foreground">
                    아직 만든 묶음이 없어요.
                  </p>
                ) : (
                  <CustomList groups={groups.data.custom} openId={open} onOpen={openGroup} />
                )}
              </section>

              <section className="flex flex-col gap-2.5">
                <SectionTitle title="기본 묶음" note="악기군이에요. 고칠 수 없고, 일정 등록에서 그대로 고를 수 있어요." />
                <ul className="flex flex-col gap-2.5">
                  {groups.data.defaults.map((group) => (
                    <li key={group.section} className="border border-border bg-card px-4 py-3">
                      <p className="text-label font-bold">{group.name}</p>
                      <p className="text-caption text-muted-foreground">{namesOf(group.parts)}</p>
                    </li>
                  ))}
                </ul>
                <p className="text-caption text-muted-foreground">
                  악기군을 바꾸려면{' '}
                  <Link to="/staff/parts" className="font-semibold text-highlight-text underline">
                    파트 관리
                  </Link>
                  에서 파트의 악기군을 바꿔 주세요. 파트가 없는 악기군은 나오지 않아요.
                </p>
              </section>
            </div>

            <div className={cn(!showForm && 'hidden md:block')}>
              {showForm ? (
                <div className="flex flex-col gap-4">
                  <Button variant="ghost" className="self-start md:hidden" onClick={() => openGroup(null)}>
                    ← 목록으로
                  </Button>
                  <h2 className="hidden text-body font-bold md:block">
                    {selected ? '묶음 수정' : '묶음 추가'}
                  </h2>
                  <PartGroupForm
                    key={selected?.id ?? 'new'}
                    group={selected ?? null}
                    parts={parts.data}
                    onSaved={(saved) => openGroup(saved.id)}
                    onDeleted={() => openGroup(null)}
                  />
                </div>
              ) : (
                <p className="border border-border bg-card p-4 text-label font-normal text-muted-foreground">
                  왼쪽에서 묶음을 고르거나 묶음 추가하기를 눌러 주세요.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
