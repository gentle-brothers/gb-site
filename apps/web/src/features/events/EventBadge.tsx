import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const TONE = {
  muted: 'border-muted-foreground text-muted-foreground',
  highlight: 'border-highlight-text text-highlight-text',
  destructive: 'border-destructive text-destructive',
}

export function EventBadge({ tone = 'muted', children }: { tone?: keyof typeof TONE; children: ReactNode }) {
  return (
    <span className={cn('self-start border px-1.5 text-caption font-bold whitespace-nowrap', TONE[tone])}>
      {children}
    </span>
  )
}
