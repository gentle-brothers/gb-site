import { PART_SECTIONS, PART_SECTION_LABEL, type PartSection } from '@gentle-brothers/shared'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

/** section이 없는(undefined) 항목은 "전체 파트" 같은 특별 선택지로 보고 맨 위에 둔다. */
export interface PartSelectItem {
  id: string
  name: string
  section?: PartSection | null
}

/** 악기군별로 묶어 보여 주는 파트 선택. 악기군을 정하지 않은 파트는 마지막 "기타"에 둔다. */
export function PartSelect({
  label,
  parts,
  value,
  onChange,
  placeholder = '파트',
  invalid,
  className,
}: {
  label: string
  parts: PartSelectItem[]
  value: string
  onChange: (partId: string) => void
  placeholder?: string
  invalid?: boolean
  className?: string
}) {
  const items = parts.map((part) => ({ value: part.id, label: part.name }))
  const special = parts.filter((part) => part.section === undefined)
  const groups = [
    ...PART_SECTIONS.map((section) => ({
      key: section as string,
      label: PART_SECTION_LABEL[section],
      parts: parts.filter((part) => part.section === section),
    })),
    { key: 'NONE', label: '기타', parts: parts.filter((part) => part.section === null) },
  ].filter((group) => group.parts.length > 0)

  return (
    <Select value={value || null} items={items} onValueChange={(next) => onChange(next ?? '')}>
      <SelectTrigger aria-label={label} aria-invalid={invalid ? true : undefined} className={cn('data-[size=default]:h-11', className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {special.map((part) => (
          <SelectItem key={part.id} value={part.id}>
            {part.name}
          </SelectItem>
        ))}
        {groups.map((group) => (
          <SelectGroup key={group.key}>
            <SelectLabel>{group.label}</SelectLabel>
            {group.parts.map((part) => (
              <SelectItem key={part.id} value={part.id}>
                {part.name}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  )
}
