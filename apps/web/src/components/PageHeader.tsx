import type { ReactNode } from 'react'

export function PageHeader({
  title,
  description,
  action,
  leading,
}: {
  title: string
  description?: ReactNode
  /** 모바일에서는 제목 아래, PC에서는 제목 오른쪽에 놓인다. */
  action?: ReactNode
  /** 제목 왼쪽에 놓는 것(프로필 사진 등) */
  leading?: ReactNode
}) {
  return (
    <header className="px-5 pb-6">
      <div className="flex h-14 items-center text-caption font-semibold tracking-widest text-muted-foreground md:hidden">
        GENTLE BROTHERS
      </div>
      <div className="md:flex md:items-end md:justify-between md:gap-6 md:pt-8">
        <div className="flex items-center gap-4">
          {leading}
          <div>
            <h1 className="text-title">{title}</h1>
            {description && (
              <p className="mt-2 text-label font-normal text-muted-foreground">
                {description}
              </p>
            )}
          </div>
        </div>
        {action && <div className="mt-4 md:mt-0 md:shrink-0">{action}</div>}
      </div>
    </header>
  )
}
