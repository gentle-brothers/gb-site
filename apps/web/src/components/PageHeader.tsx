import type { ReactNode } from 'react'

export function PageHeader({
  title,
  description,
}: {
  title: string
  description?: ReactNode
}) {
  return (
    <header className="px-5 pb-6">
      <div className="flex h-14 items-center text-caption font-semibold tracking-widest text-muted-foreground md:hidden">
        GENTLE BROTHERS
      </div>
      <h1 className="text-title md:pt-8">{title}</h1>
      {description && (
        <p className="mt-2 text-label font-normal text-muted-foreground">
          {description}
        </p>
      )}
    </header>
  )
}
