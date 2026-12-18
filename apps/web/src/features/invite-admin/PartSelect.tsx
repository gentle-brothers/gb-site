import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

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
  parts: { id: string; name: string }[]
  value: string
  onChange: (partId: string) => void
  placeholder?: string
  invalid?: boolean
  className?: string
}) {
  const items = parts.map((part) => ({ value: part.id, label: part.name }))
  return (
    <Select value={value || null} items={items} onValueChange={(next) => onChange(next ?? '')}>
      <SelectTrigger aria-label={label} aria-invalid={invalid ? true : undefined} className={cn('data-[size=default]:h-11', className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
