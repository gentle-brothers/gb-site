import { useState, type FormEvent } from 'react'
import {
  createPostSchema,
  POST_BODY_MAX_LENGTH,
  POST_TITLE_MAX_LENGTH,
  updatePostSchema,
  type PostDetailDto,
  type PostKind,
} from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toast'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { TargetParts } from '@/features/events/TargetParts'
import { FormCard, FormField, type Errors } from '@/features/registration/FormCard'
import { ApiError } from '@/lib/api'
import { KIND_LABEL } from './format'
import { useCreatePost, usePostFormOptions, useUpdatePost } from './hooks'
import { PostEditor } from './PostEditor'

/** 단일 선택 토글. 이미 켜진 것을 다시 눌러도 꺼지지 않는다. */
function Single<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <ToggleGroup
      variant="outline"
      spacing={2}
      aria-label={label}
      className="flex-wrap"
      value={[value]}
      onValueChange={(next) => next[0] && onChange(next[0] as T)}
    >
      {options.map((o) => (
        <ToggleGroupItem key={o.value} value={o.value}>
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/**
 * 공지와 소식 쓰기·고치기(PO-02, PO-04). post가 있으면 제목과 본문만 고친다.
 * 종류와 대상은 저장한 뒤 바꿀 수 없어 글 보기에서만 알려 준다.
 */
export function PostForm({
  post,
  onSaved,
  onCancel,
}: {
  post?: PostDetailDto
  onSaved: (post: PostDetailDto) => void
  onCancel: () => void
}) {
  const options = usePostFormOptions()
  const create = useCreatePost()
  const update = useUpdatePost()
  const [kind, setKind] = useState<PostKind>(post?.kind ?? 'NOTICE')
  const [title, setTitle] = useState(post?.title ?? '')
  const [body, setBody] = useState(post?.body ?? '')
  const [length, setLength] = useState<number | null>(null)
  const [scope, setScope] = useState<'ALL' | 'PARTS'>('ALL')
  const [partIds, setPartIds] = useState<string[]>([])
  /** 알림 보내기. 안 건드리면 공지는 보내고 소식은 보내지 않는다. */
  const [notifyChoice, setNotifyChoice] = useState<boolean | null>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [message, setMessage] = useState<string | null>(null)
  const pending = create.isPending || update.isPending

  if (!post && options.isPending) return <p className="px-5 text-label text-muted-foreground">불러오는 중이에요.</p>
  if (!post && !options.data) {
    return (
      <div className="flex flex-col items-start gap-3 px-5">
        <p role="alert" className="text-label text-destructive">쓰기 화면을 불러오지 못했어요.</p>
        <Button variant="outline" onClick={() => void options.refetch()}>다시 불러오기</Button>
      </div>
    )
  }
  const opts = options.data
  const canNotice = opts?.canWriteNotice ?? false
  // 공지를 쓸 수 없는 단원은 소식으로 고정이다.
  const effectiveKind: PostKind = post ? post.kind : canNotice ? kind : 'NEWS'
  const isStaffWriter = canNotice
  const minePart = opts?.parts[0]

  const clear = (key: string) => {
    setErrors((e) => ({ ...e, [key]: '' }))
    setMessage(null)
  }

  const fail = (error: unknown) =>
    setMessage(
      error instanceof ApiError && error.status === 400
        ? error.message
        : '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
    )

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (post) {
      const parsed = updatePostSchema.safeParse({ title, body })
      if (!parsed.success) return showIssues(parsed.error.issues)
      if (post.kind === 'NOTICE' && !parsed.data.title) return showIssues([{ path: ['title'], message: '공지는 제목을 입력해 주세요' }])
      update.mutate(
        { id: post.id, ...parsed.data },
        { onSuccess: (saved) => { toast.add({ title: '수정 완료했어요' }); onSaved(saved) }, onError: fail },
      )
      return
    }
    const parsed = createPostSchema.safeParse({
      kind: effectiveKind,
      title,
      body,
      targetScope: scope,
      notify: notifyChoice ?? effectiveKind === 'NOTICE',
      partIds: scope === 'PARTS' ? (isStaffWriter ? partIds : minePart ? [minePart.id] : []) : [],
    })
    if (!parsed.success) return showIssues(parsed.error.issues)
    create.mutate(parsed.data, {
      onSuccess: (saved) => { toast.add({ title: '올렸어요' }); onSaved(saved) },
      onError: fail,
    })
  }

  const showIssues = (issues: { path: PropertyKey[]; message: string }[]) => {
    const next: Errors = {}
    for (const issue of issues) next[String(issue.path[0])] ??= issue.message
    setErrors(next)
    setMessage('입력을 확인해 주세요.')
  }

  const submitLabel = post ? '수정하기' : effectiveKind === 'NOTICE' ? '공지 올리기' : '소식 올리기'
  const tooLong = length !== null && length > POST_BODY_MAX_LENGTH

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 px-5 pb-6 md:px-0">
      <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,1fr)_22rem] md:items-start">
        <div className="flex flex-col gap-4">
          {!post && isStaffWriter && (
            <FormCard title="종류" note={effectiveKind === 'NOTICE' ? '읽음이 기록돼요' : undefined}>
              <Single
                label="글 종류"
                value={kind}
                options={[{ value: 'NOTICE', label: '공지' }, { value: 'NEWS', label: '소식' }]}
                onChange={(next) => { setKind(next); clear('title') }}
              />
            </FormCard>
          )}
          <FormCard title="내용">
            <FormField
              label="제목"
              required={effectiveKind === 'NOTICE'}
              error={errors.title}
            >
              <Input
                value={title}
                maxLength={POST_TITLE_MAX_LENGTH}
                placeholder={effectiveKind === 'NOTICE' ? '공지 제목' : '제목 없이 써도 돼요'}
                aria-invalid={errors.title ? true : undefined}
                onChange={(e) => { setTitle(e.target.value); clear('title') }}
              />
            </FormField>
            <FormField label="본문" required error={errors.body}>
              <PostEditor
                label="본문"
                value={body}
                invalid={!!errors.body || tooLong}
                onChange={(html, len) => { setBody(html); setLength(len); clear('body') }}
              />
              <p className={tooLong ? 'text-right text-caption text-destructive' : 'text-right text-caption text-muted-foreground'}>
                {length ?? 0} / {POST_BODY_MAX_LENGTH}
              </p>
            </FormField>
          </FormCard>
        </div>

        <div className="flex flex-col gap-4">
          {!post && (
            <FormCard title="대상" note={effectiveKind === 'NOTICE' ? '알림이 가요' : undefined}>
              {isStaffWriter ? (
                <>
                  <Single
                    label="대상"
                    value={scope}
                    options={[{ value: 'ALL', label: '전체 단원' }, { value: 'PARTS', label: '일부 파트' }]}
                    onChange={(next) => { setScope(next); clear('partIds') }}
                  />
                  {scope === 'PARTS' && opts && (
                    <TargetParts
                      options={opts}
                      value={partIds}
                      onChange={(ids) => { setPartIds(ids); clear('partIds') }}
                      error={errors.partIds}
                    />
                  )}
                </>
              ) : (
                <>
                  <Single
                    label="대상"
                    value={scope}
                    options={[
                      { value: 'ALL', label: '전체 단원' },
                      ...(minePart ? [{ value: 'PARTS' as const, label: `내 파트 (${minePart.name})` }] : []),
                    ]}
                    onChange={setScope}
                  />
                  {scope === 'PARTS' && (
                    <p className="text-caption text-muted-foreground">
                      같은 파트 단원과 운영진에게만 보여요.
                    </p>
                  )}
                </>
              )}
            </FormCard>
          )}
          {post && (
            <p className="text-caption text-muted-foreground">
              {KIND_LABEL[post.kind]}의 종류와 대상은 저장한 뒤에 바꿀 수 없어요.
            </p>
          )}

          {!post && (
            <FormCard title="알림">
              <Field orientation="horizontal">
                <Checkbox
                  id="post-notify"
                  checked={notifyChoice ?? effectiveKind === 'NOTICE'}
                  onCheckedChange={(checked) => setNotifyChoice(checked === true)}
                />
                <div className="flex flex-col">
                  <FieldLabel htmlFor="post-notify">알림 보내기</FieldLabel>
                  <FieldDescription>
                    {effectiveKind === 'NOTICE'
                      ? '공지 알림을 켜 둔 대상 단원에게 바로 가요. 끄면 알림 없이 올라가요.'
                      : '소식 알림을 켜 둔 대상 단원에게 가요. 꼭 알려야 할 때만 켜 주세요.'}
                  </FieldDescription>
                </div>
              </Field>
            </FormCard>
          )}

          {message && <p role="alert" className="text-label text-destructive">{message}</p>}

          <div className="hidden gap-2 md:flex">
            <Button type="submit" size="lg" className="flex-1" disabled={pending}>{submitLabel}</Button>
            <Button type="button" size="lg" variant="outline" onClick={onCancel}>취소</Button>
          </div>
        </div>
      </div>

      <div className="sticky bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] -mx-5 border-t border-border bg-background px-5 py-3 md:hidden">
        <Button type="submit" size="lg" className="w-full" disabled={pending}>{submitLabel}</Button>
      </div>
    </form>
  )
}
