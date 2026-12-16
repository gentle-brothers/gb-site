import { useSearchParams } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { BulkForm } from '@/features/registration/BulkForm'
import { MemberForm } from '@/features/registration/MemberForm'

/** 단원 등록 (ST-11, ST-12). 앱을 쓰기 전부터 있던 단원을 명단에 올린다. */
export function MemberNewPage() {
  const [params, setParams] = useSearchParams()
  const mode = params.get('mode') === 'bulk' ? 'bulk' : 'one'

  return (
    <div className={cn('mx-auto w-full', mode === 'bulk' ? 'max-w-3xl' : 'max-w-xl')}>
      <PageHeader
        title="단원 등록"
        description="앱을 쓰기 전부터 있던 단원을 명단에 등록해요. 본인이 로그인해 가입 신청하면 이 단원에 병합해서 연결해요."
      />
      <Tabs
        value={mode}
        onValueChange={(value) => setParams(value === 'bulk' ? { mode: 'bulk' } : {})}
        className="mb-6"
      >
        <TabsList variant="line" aria-label="등록 방식" className="mx-5 w-auto md:w-fit">
          <TabsTrigger value="one">
            <span className="md:hidden">한 명씩</span>
            <span className="hidden md:inline">한 명씩 등록</span>
          </TabsTrigger>
          <TabsTrigger value="bulk">
            <span className="md:hidden">여러 명 (CSV)</span>
            <span className="hidden md:inline">여러 명 등록 (붙여넣기 · CSV)</span>
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {mode === 'bulk' ? <BulkForm /> : <MemberForm />}
    </div>
  )
}
