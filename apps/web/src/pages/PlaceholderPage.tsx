import { PageHeader } from '@/components/PageHeader'

/** 아직 만들지 않은 탭 화면. 각 기능 이슈에서 교체한다. */
export function PlaceholderPage({ title }: { title: string }) {
  return (
    <PageHeader title={title} description="준비 중이에요." />
  )
}
