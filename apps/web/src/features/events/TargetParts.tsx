import type { EventFormOptions } from '@gentle-brothers/shared'
import { FieldError } from '@/components/ui/field'
import { Toggle } from '@/components/ui/toggle'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { groupParts } from '@/features/registration/PartChips'

/**
 * 대상 파트 고르기. 묶음 칩을 누르면 그 파트들이 한꺼번에 선택되고(다시 누르면 해제),
 * 파트 칩으로 하나씩 더하거나 뺀다. 저장할 때는 파트만 보낸다.
 */
export function TargetParts({
  options,
  value,
  onChange,
  requiredName,
  error,
}: {
  options: Pick<EventFormOptions, 'parts' | 'groups'>
  value: string[]
  onChange: (partIds: string[]) => void
  /** 반드시 들어가야 하는 내 파트 이름. 제한이 없으면 생략한다. */
  requiredName?: string
  error?: string
}) {
  // 비공개 파트는 새로 고를 수 없고, 이미 대상인 것만 보여 준다.
  const parts = options.parts.filter((part) => part.isActive || value.includes(part.id))

  const toggleGroup = (partIds: string[], pressed: boolean) =>
    onChange(
      pressed
        ? [...new Set([...value, ...partIds])]
        : value.filter((id) => !partIds.includes(id)),
    )

  return (
    <div className="flex flex-col gap-4">
      {requiredName && (
        <p className="text-caption text-muted-foreground">
          내 파트(<b className="text-foreground">{requiredName}</b>)가 하나 이상 들어가야 해요.
        </p>
      )}
      {error && <FieldError>{error}</FieldError>}

      <div className="flex flex-col gap-2">
        <span className="text-caption font-semibold text-highlight-text">묶음으로 고르기</span>
        <div role="group" aria-label="묶음으로 고르기" className="flex flex-wrap gap-2">
          {options.groups.map((group) => (
            <Toggle
              key={group.key}
              variant="outline"
              pressed={group.partIds.every((id) => value.includes(id))}
              onPressedChange={(pressed) => toggleGroup(group.partIds, pressed)}
            >
              {group.name}
            </Toggle>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-border pt-3">
        <span className="text-label font-bold">파트</span>
        <span className="text-label text-highlight-text" aria-live="polite">
          {value.length}개 파트 선택
        </span>
      </div>
      {groupParts(parts).map((section) => (
        <div key={section.key} className="flex flex-col gap-2">
          <span className="text-caption font-semibold text-highlight-text">{section.label}</span>
          <ToggleGroup
            multiple
            variant="outline"
            spacing={2}
            aria-label={section.label}
            className="flex-wrap"
            value={value.filter((id) => section.parts.some((part) => part.id === id))}
            onValueChange={(next) =>
              onChange([
                ...value.filter((id) => !section.parts.some((part) => part.id === id)),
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
        </div>
      ))}
    </div>
  )
}
