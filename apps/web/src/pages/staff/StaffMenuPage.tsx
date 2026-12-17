import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { manageGroups } from '@/app/staffNav'
import { useWaitingCount } from '@/features/approvals/hooks'

/** 모바일 하단 "관리" 탭이 여는 메뉴 화면 (ST-00). PC에서는 왼쪽 메뉴로 바로 이동한다. */
export function StaffMenuPage() {
  const waiting = useWaitingCount()
  return (
    <div className="mx-auto max-w-120 md:mx-0">
      <PageHeader title="관리" />
      {manageGroups.map((group) => (
        <section key={group.label} aria-label={group.label}>
          <h2 className="px-5 pt-2 pb-2 text-caption font-semibold text-muted-foreground">
            {group.label}
          </h2>
          <ul className="border-t border-border bg-card">
            {group.items.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="flex min-h-18 items-center gap-3 border-b border-border px-5 py-3 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                >
                  <span className="flex-1">
                    <span className="block text-body font-bold">
                      {item.label}
                      {item.to === '/staff/approvals' && !!waiting && (
                        <span className="ml-2 bg-primary px-1.5 py-0.5 text-caption font-semibold text-primary-foreground">
                          {waiting}
                        </span>
                      )}
                    </span>
                    <span className="block text-caption text-muted-foreground">
                      {item.description}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden
                    className="size-4.5 text-muted-foreground"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
