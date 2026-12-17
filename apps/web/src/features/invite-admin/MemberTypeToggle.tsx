import { MEMBER_TYPE_LABEL, type MemberType } from '@gentle-brothers/shared'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

export function MemberTypeToggle({ value, onChange }: { value: MemberType; onChange: (value: MemberType) => void }) {
  return (
    <ToggleGroup
      variant="outline"
      spacing={2}
      aria-label="신분"
      className="grid w-full grid-cols-2"
      value={[value]}
      onValueChange={(next) => next[0] && onChange(next[0] as MemberType)}
    >
      {(['NEW', 'REGULAR'] as const).map((type) => (
        <ToggleGroupItem key={type} value={type}>
          {MEMBER_TYPE_LABEL[type]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
