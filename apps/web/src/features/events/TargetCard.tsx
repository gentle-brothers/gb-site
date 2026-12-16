import type { EventFormOptions, EventTargetScope } from '@gentle-brothers/shared'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { FormCard } from '@/features/registration/FormCard'
import { TargetParts } from './TargetParts'

/** 일정 대상(전체 또는 파트). 둘 다 할 수 있는 사람에게만 범위 선택을 보여 준다. */
export function TargetCard({
  options,
  allowAll,
  allowParts,
  scope,
  partIds,
  requiredName,
  error,
  onScope,
  onParts,
}: {
  options: EventFormOptions
  allowAll: boolean
  allowParts: boolean
  scope: EventTargetScope
  partIds: string[]
  requiredName?: string
  error?: string
  onScope: (scope: EventTargetScope) => void
  onParts: (partIds: string[]) => void
}) {
  return (
    <FormCard title={scope === 'PARTS' ? '대상 파트' : '대상'}>
      {allowAll && allowParts && (
        <ToggleGroup
          variant="outline"
          spacing={2}
          aria-label="대상 범위"
          className="grid w-full grid-cols-2"
          value={[scope]}
          onValueChange={(value) => value[0] && onScope(value[0] as EventTargetScope)}
        >
          <ToggleGroupItem value="ALL">전체</ToggleGroupItem>
          <ToggleGroupItem value="PARTS">파트</ToggleGroupItem>
        </ToggleGroup>
      )}
      {scope === 'ALL' ? (
        <div className="flex flex-col gap-0.5 border border-border bg-muted px-4 py-3">
          <span className="text-label font-bold">전체 단원</span>
          <span className="text-caption text-muted-foreground">
            파트 일정은 파트장, 악장, 수석, 부수석이 만들어요.
          </span>
        </div>
      ) : (
        <TargetParts
          options={options}
          value={partIds}
          onChange={onParts}
          requiredName={requiredName}
          error={error}
        />
      )}
    </FormCard>
  )
}
