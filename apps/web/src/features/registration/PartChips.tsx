import { PART_SECTIONS, PART_SECTION_LABEL, type PartSection } from '@gentle-brothers/shared'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

export interface PartChoice {
  id: string
  name: string
  section: PartSection | null
  isActive: boolean
}

/** 악기군 순서로 묶는다. 악기군을 아직 정하지 않은 파트는 마지막 "기타"에 둔다. 파트 순서는 입력 순서를 지킨다. */
export function groupParts(parts: PartChoice[]) {
  const groups = PART_SECTIONS.map((section) => ({
    key: section as string,
    label: PART_SECTION_LABEL[section],
    parts: parts.filter((part) => part.section === section),
  }))
  groups.push({ key: 'NONE', label: '기타', parts: parts.filter((part) => !part.section) })
  return groups.filter((group) => group.parts.length > 0)
}

/** 파트 고르기. 악기군마다 선택칩을 펼쳐 놓고 하나를 누른다. */
export function PartChips({
  parts,
  value,
  onChange,
  invalid,
}: {
  parts: PartChoice[]
  value: string
  onChange: (id: string) => void
  invalid?: boolean
}) {
  return (
    <div
      role="group"
      aria-label="파트"
      aria-invalid={invalid ? true : undefined}
      className="flex flex-col gap-4"
    >
      {groupParts(parts).map((group) => (
        <div key={group.key} className="flex flex-col gap-2">
          <span className="text-caption font-semibold text-highlight-text">{group.label}</span>
          <ToggleGroup
            variant="outline"
            spacing={2}
            value={value ? [value] : []}
            onValueChange={(next) => onChange(next[0] ?? '')}
            aria-label={group.label}
            className="flex-wrap"
          >
            {group.parts.map((part) => (
              <ToggleGroupItem key={part.id} value={part.id}>
                {part.name}
                {!part.isActive && <span className="text-caption text-muted-foreground">비공개</span>}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      ))}
    </div>
  )
}
