import { PageHeader } from '@/components/PageHeader'

// 가입 신청 폼(파트, 이름, 연락처, 동의)은 #8에서 구현한다.
export function SignupPage() {
  return (
    <div className="mx-auto min-h-dvh max-w-120">
      <PageHeader
        title="가입 신청"
        description="가입 신청 화면은 준비 중이에요."
      />
    </div>
  )
}
