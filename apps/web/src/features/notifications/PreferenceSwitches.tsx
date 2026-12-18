import type { NotificationPreferenceDto } from '@gentle-brothers/shared'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Switch } from '@/components/ui/switch'
import { usePreference, useSetPreference } from './hooks'

const ROWS: { key: keyof NotificationPreferenceDto; label: string; description: string }[] = [
  { key: 'notice', label: '공지 알림', description: '새 공지가 올라오면 알려요' },
  { key: 'news', label: '소식 알림', description: '소식을 쓴 사람이 알림을 보낼 때만 와요' },
]

/** 공지 알림과 소식 알림 스위치. 내 정보와 게시판이 같은 설정을 쓴다. */
export function PreferenceSwitches({ idPrefix, describe = true }: { idPrefix: string; describe?: boolean }) {
  const preference = usePreference()
  const set = useSetPreference()
  if (preference.isError) {
    return <p role="alert" className="text-label font-normal text-destructive">알림 설정을 불러오지 못했어요.</p>
  }
  const value = preference.data
  return (
    <div className="flex flex-col">
      {ROWS.map((row) => (
        <Field key={row.key} orientation="horizontal" className="min-h-14 items-center justify-between border-t border-border py-1.5 first:border-t-0">
          <div className="flex flex-col">
            <FieldLabel htmlFor={`${idPrefix}-${row.key}`} className="text-body font-bold">{row.label}</FieldLabel>
            {describe && <FieldDescription>{row.description}</FieldDescription>}
          </div>
          <Switch
            id={`${idPrefix}-${row.key}`}
            checked={value?.[row.key] ?? true}
            disabled={!value}
            onCheckedChange={(checked) => value && set.mutate({ ...value, [row.key]: checked })}
          />
        </Field>
      ))}
    </div>
  )
}
