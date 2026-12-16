import { useState, type FormEvent } from 'react'
import { concertInputSchema, type ConcertDto } from '@gentle-brothers/shared'
import { DatePicker } from '@/components/DatePicker'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { FormCard } from '@/features/registration/FormCard'
import { cn } from '@/lib/utils'
import { errorText } from './errorText'
import { useSaveConcert } from './hooks'

type Errors = Partial<Record<'name' | 'date', string>>

/** 공연 추가와 수정. concert가 없으면 새 공연이다. */
export function ConcertInfoForm({
  concert,
  onSaved,
}: {
  concert: ConcertDto | null
  onSaved: (saved: ConcertDto) => void
}) {
  const save = useSaveConcert(concert?.id)
  const [name, setName] = useState(concert?.name ?? '')
  const [date, setDate] = useState(concert?.date ?? '')
  const [isCurrent, setCurrent] = useState(concert?.isCurrent ?? true)
  const [maxDate] = useState(() => `${new Date().getFullYear() + 3}-12-31`)
  const [errors, setErrors] = useState<Errors>({})
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setMessage(null)
    const parsed = concertInputSchema.safeParse({ name, date, isCurrent })
    if (!parsed.success) {
      const next: Errors = {}
      for (const issue of parsed.error.issues) next[issue.path[0] as keyof Errors] ??= issue.message
      return setErrors(next)
    }
    setErrors({})
    save.mutate(parsed.data, {
      onSuccess: (saved) => {
        setMessage({ ok: true, text: '저장했어요.' })
        onSaved(saved)
      },
      onError: (error) => setMessage({ ok: false, text: errorText(error) }),
    })
  }

  return (
    <form noValidate onSubmit={submit}>
      <FormCard title="공연 정보">
        <Field data-invalid={errors.name ? true : undefined}>
          <FieldLabel htmlFor="concert-name">공연 이름</FieldLabel>
          <Input
            id="concert-name"
            className="h-11"
            value={name}
            placeholder="예: 제31회 정기연주회"
            aria-invalid={errors.name ? true : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          {errors.name && <FieldError>{errors.name}</FieldError>}
        </Field>
        <Field data-invalid={errors.date ? true : undefined}>
          <FieldLabel>공연 날짜</FieldLabel>
          <DatePicker
            aria-label="공연 날짜"
            className="h-11"
            value={date}
            max={maxDate}
            invalid={Boolean(errors.date)}
            onChange={setDate}
          />
          {errors.date && <FieldError>{errors.date}</FieldError>}
        </Field>
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <Checkbox checked={isCurrent} onCheckedChange={(checked) => setCurrent(checked)} />
          <span className="flex flex-col">
            <span className="text-label font-bold">준비 중인 공연</span>
            <span className="text-caption text-muted-foreground">
              연습곡은 이 공연에서 골라요. 한 공연만 정할 수 있어요.
            </span>
          </span>
        </label>
        <Button type="submit" size="lg" disabled={save.isPending}>
          {concert ? '저장하기' : '공연 추가하기'}
        </Button>
        {message && (
          <p
            role={message.ok ? 'status' : 'alert'}
            className={cn('text-label', message.ok ? 'text-highlight-text' : 'text-destructive')}
          >
            {message.text}
          </p>
        )}
      </FormCard>
    </form>
  )
}
