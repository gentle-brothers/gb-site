import { useState, type FormEvent } from 'react'
import {
  ApiErrorCode,
  createPartGroupSchema,
  PART_GROUP_NAME_MAX_LENGTH,
  type PartGroupSummary,
} from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { FormCard } from '@/features/registration/FormCard'
import { groupParts, type PartChoice } from '@/features/registration/PartChips'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useCreatePartGroup, useDeletePartGroup, useUpdatePartGroup } from './hooks'

type Errors = Partial<Record<'name' | 'partIds', string>>

const messageOf = (error: unknown) => {
  if (error instanceof ApiError && error.code === ApiErrorCode.PART_GROUP_NAME_TAKEN) {
    return '이미 있는 묶음 이름이에요.'
  }
  return '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id))

/** 파트 묶음 추가와 수정(ST-09). group이 없으면 새 묶음이다. 다른 묶음을 열 때는 key로 폼을 새로 만든다. */
export function PartGroupForm({
  group,
  parts,
  onSaved,
  onDeleted,
}: {
  group: PartGroupSummary | null
  parts: PartChoice[]
  onSaved: (group: PartGroupSummary) => void
  onDeleted: () => void
}) {
  const create = useCreatePartGroup()
  const update = useUpdatePartGroup()
  const remove = useDeletePartGroup()
  const initialIds = group?.parts.map((part) => part.id) ?? []
  const [name, setName] = useState(group?.name ?? '')
  const [partIds, setPartIds] = useState(initialIds)
  const [errors, setErrors] = useState<Errors>({})
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [confirming, setConfirming] = useState(false)

  const pending = create.isPending || update.isPending || remove.isPending
  const dirty = !group || name !== group.name || !sameSet(partIds, initialIds)

  /** 악기군 하나의 선택이 바뀌면 그 악기군 밖의 선택은 그대로 두고 합친다. */
  const toggle = (inGroup: PartChoice[], next: string[]) => {
    const others = partIds.filter((id) => !inGroup.some((part) => part.id === id))
    setPartIds([...others, ...next])
    setErrors((current) => ({ ...current, partIds: undefined }))
    setMessage(null)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const parsed = createPartGroupSchema.safeParse({ name, partIds })
    if (!parsed.success) {
      const next: Errors = {}
      for (const issue of parsed.error.issues) {
        next[issue.path[0] as keyof Errors] ??= issue.message
      }
      setErrors(next)
      return setMessage({ kind: 'error', text: '입력을 확인해 주세요.' })
    }
    setErrors({})
    const onError = (error: unknown) => setMessage({ kind: 'error', text: messageOf(error) })
    if (group) {
      update.mutate(
        { id: group.id, ...parsed.data },
        {
          onSuccess: (saved) => {
            setMessage({ kind: 'ok', text: '저장했어요.' })
            onSaved(saved)
          },
          onError,
        },
      )
    } else {
      create.mutate(parsed.data, { onSuccess: onSaved, onError })
    }
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <FormCard title="묶음 이름">
        <Field data-invalid={errors.name ? true : undefined}>
          <FieldLabel htmlFor="group-name">이름</FieldLabel>
          <Input
            id="group-name"
            value={name}
            placeholder="예: 목관 + 호른"
            aria-invalid={errors.name ? true : undefined}
            onChange={(event) => {
              setName(event.target.value)
              setErrors((current) => ({ ...current, name: undefined }))
              setMessage(null)
            }}
          />
          <FieldDescription>
            {PART_GROUP_NAME_MAX_LENGTH}자까지. 기본 묶음(악기군) 이름과 같게 쓸 수 없어요.
          </FieldDescription>
          {errors.name && <FieldError>{errors.name}</FieldError>}
        </Field>
      </FormCard>

      <FormCard title="포함할 파트">
        <p className="self-end text-label text-highlight-text" aria-live="polite">
          {partIds.length}개 선택
        </p>
        {groupParts(parts).map((section) => (
          <div key={section.key} className="flex flex-col gap-2">
            <span className="text-caption font-semibold text-highlight-text">{section.label}</span>
            <ToggleGroup
              multiple
              variant="outline"
              spacing={2}
              value={partIds.filter((id) => section.parts.some((part) => part.id === id))}
              onValueChange={(next) => toggle(section.parts, next as string[])}
              aria-label={section.label}
              className="flex-wrap"
            >
              {section.parts.map((part) => (
                <ToggleGroupItem key={part.id} value={part.id}>
                  {part.name}
                  {!part.isActive && <span className="text-caption text-muted-foreground">비공개</span>}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        ))}
        {errors.partIds && <FieldError>{errors.partIds}</FieldError>}
        <p className="text-caption text-muted-foreground">
          공개하지 않은 파트도 고를 수 있어요. 공개하지 않은 파트는 일정 대상에서 빠져요.
        </p>
      </FormCard>

      {group && (
        <FormCard title="묶음 삭제">
          <p className="text-caption text-muted-foreground">
            묶음을 지워도 이미 만든 일정의 대상 파트는 그대로 남아요. 일정에는 개별 파트로 저장되기 때문이에요.
          </p>
          {confirming ? (
            <div role="alertdialog" aria-label="묶음 삭제 확인" className="flex flex-col gap-3 border border-destructive p-3">
              <p className="text-label">‘{group.name}’ 묶음을 삭제할까요?</p>
              <div className="flex gap-2">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setConfirming(false)}>
                  취소하기
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 border-destructive text-destructive"
                  disabled={pending}
                  onClick={() =>
                    remove.mutate(group.id, {
                      onSuccess: onDeleted,
                      onError: () => setMessage({ kind: 'error', text: '삭제하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }),
                    })
                  }
                >
                  삭제하기
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" variant="outline" className="w-full border-destructive text-destructive" onClick={() => setConfirming(true)}>
              삭제하기
            </Button>
          )}
        </FormCard>
      )}

      {message && (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={cn('text-label', message.kind === 'error' ? 'text-destructive' : 'text-highlight-text')}
        >
          {message.text}
        </p>
      )}

      <div className="hidden md:block">
        <Button type="submit" disabled={pending || !dirty}>
          저장하기
        </Button>
      </div>
      {/* 모바일은 하단 탭 바로 위에 고정해 한 손으로 누를 수 있게 한다. */}
      <div className="sticky bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] -mx-5 border-t border-border bg-background px-5 py-3 md:hidden">
        <Button type="submit" size="lg" className="w-full" disabled={pending || !dirty}>
          저장하기
        </Button>
      </div>
    </form>
  )
}
