import { useState } from 'react'
import type { EventFormOptions } from '@gentle-brothers/shared'
import { Toggle } from '@/components/ui/toggle'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { groupParts } from '@/features/registration/PartChips'

/** 1부·2부의 참석 파트 고르기. 묶음 칩이 기본이고 파트 칩은 펼쳐서 고른다. */
export function SegmentParts({
  options,
  targetPartIds,
  value,
  onChange,
}: {
  options: EventFormOptions
  /** 고를 수 있는 파트(일정 대상) */
  targetPartIds: string[]
  value: string[]
  onChange: (partIds: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const parts = options.parts.filter((p) => targetPartIds.includes(p.id) || value.includes(p.id))
  const groups = options.groups
    .map((g) => ({ ...g, partIds: g.partIds.filter((id) => targetPartIds.includes(id)) }))
    .filter((g) => g.partIds.length > 0)

  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="묶음으로 고르기" className="flex flex-wrap gap-2">
        {groups.map((group) => (
          <Toggle
            key={group.key}
            variant="outline"
            pressed={group.partIds.every((id) => value.includes(id))}
            onPressedChange={(pressed) =>
              onChange(
                pressed
                  ? [...new Set([...value, ...group.partIds])]
                  : value.filter((id) => !group.partIds.includes(id)),
              )
            }
          >
            {group.name}
          </Toggle>
        ))}
      </div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="min-h-11 self-start text-label text-highlight-text underline"
      >
        파트 하나씩 고르기 ({value.length}개 파트 선택)
      </button>
      {open &&
        groupParts(parts).map((section) => (
          <ToggleGroup
            key={section.key}
            multiple
            variant="outline"
            spacing={2}
            aria-label={section.label}
            className="flex-wrap"
            value={value.filter((id) => section.parts.some((p) => p.id === id))}
            onValueChange={(next) =>
              onChange([
                ...value.filter((id) => !section.parts.some((p) => p.id === id)),
                ...(next as string[]),
              ])
            }
          >
            {section.parts.map((part) => (
              <ToggleGroupItem key={part.id} value={part.id}>
                {part.name}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ))}
    </div>
  )
}
