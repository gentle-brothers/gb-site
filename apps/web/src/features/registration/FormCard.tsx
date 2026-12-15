import type { ReactNode } from 'react'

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
