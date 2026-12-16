import type { ReactNode } from 'react'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'

export type Errors = Record<string, string>

/** 묶음 카드. 비슷한 입력 항목을 하나로 묶어 보여 준다. */
export function FormCard({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5 border border-border bg-card p-4">
      <h2 className="text-body font-bold">
        {title}
        {note && <span className="ml-2 text-caption font-normal text-muted-foreground">· {note}</span>}
      </h2>
      {children}
    </section>
  )
}

export function FormField({
  label,
  required,
  hint,
  error,
  children,
}: {
  label: string
  required?: boolean
  hint?: string
  error?: string
  children: ReactNode
}) {
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel>
        {label}
        <span className="font-normal text-muted-foreground">({required ? '필수' : '선택'})</span>
      </FieldLabel>
      {children}
      {hint && <FieldDescription>{hint}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}
