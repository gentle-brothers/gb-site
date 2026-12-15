import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/**
 * 클래스 이름 병합. 우리 글자 크기 토큰(text-title 등)을 등록해 두어야
 * `text-body`(크기)와 `text-primary-foreground`(색)를 서로 충돌하는 것으로 오해해 지우지 않는다.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["title", "heading", "body", "label", "caption"],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
