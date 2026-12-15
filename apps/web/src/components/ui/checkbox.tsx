import type { ComponentProps } from "react"
import { Check } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * 체크박스. 22px 상자이고, 켜지면 배경이 primary가 되며 체크 아이콘이 보인다.
 * 아이콘 색은 primary-foreground라 라이트와 다크 모두 대비가 맞는다.
 * 감싸는 label을 눌러도 켜지도록 label과 함께 쓴다.
 */
function Checkbox({
  className,
  ...props
}: Omit<ComponentProps<"input">, "type">) {
  return (
    <span className="relative inline-flex size-5.5 shrink-0">
      <input
        type="checkbox"
        data-slot="checkbox"
        className={cn(
          "peer size-full cursor-pointer appearance-none border border-input bg-background outline-none transition-colors checked:border-primary checked:bg-primary focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive",
          className
        )}
        {...props}
      />
      <Check
        aria-hidden
        strokeWidth={3}
        className="pointer-events-none absolute inset-0 m-auto size-3.5 text-primary-foreground opacity-0 peer-checked:opacity-100"
      />
    </span>
  )
}

export { Checkbox }
