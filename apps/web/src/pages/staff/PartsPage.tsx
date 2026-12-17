import { useState, type FormEvent } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import {
  ApiErrorCode,
  createPartSchema,
  PART_SECTION_LABEL,
  PART_SECTIONS,
  type PartSection,
  type PartSummary,
} from '@gentle-brothers/shared'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  useCreatePart,
  useDeletePart,
  useParts,
  useReorderParts,
  useUpdatePart,
} from '@/features/parts/hooks'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'

/** 서버 오류를 사용자에게 보여줄 문구로 바꾼다. */
const messageOf = (error: unknown) => {
  if (error instanceof ApiError) {
    if (error.code === ApiErrorCode.PART_NAME_TAKEN) {
      return '이미 있는 파트 이름이에요.'
    }
    if (error.code === ApiErrorCode.PART_IN_USE) {
      if (error.message.startsWith('일정')) {
        return '일정 대상으로 쓰인 파트라 삭제할 수 없어요. 쓰지 않으면 비공개로 바꿔 주세요.'
      }
      return '이 파트에 속한 단원이 있어 삭제할 수 없어요. 탈단 단원도 포함해서 세요. 단원을 다른 파트로 옮기거나, 쓰지 않으면 비공개로 바꿔 주세요.'
    }
    if (error.code === ApiErrorCode.PART_ORDER_MISMATCH) {
      return '파트 목록이 바뀌었어요. 최신 목록으로 새로 불러왔어요.'
    }
    if (error.status === 403) return '운영진만 쓸 수 있어요.'
  }
  return '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
}

type DialogState = { part: PartSummary | null } | null

/** 파트 관리 (ST-10). 단원이 없는 파트만 삭제할 수 있고, 쓰지 않으면 비공개로 바꾼다. */
export function PartsPage() {
  const { data: parts, isPending, isError, refetch } = useParts()
  const update = useUpdatePart()
  const reorder = useReorderParts()
  const [dialog, setDialog] = useState<DialogState>(null)

  const busy = update.isPending || reorder.isPending
  const actionError = update.error ?? reorder.error

  const move = (index: number, delta: -1 | 1) => {
    if (!parts) return
    const ids = parts.map((part) => part.id)
    const target = index + delta
    ;[ids[index], ids[target]] = [ids[target]!, ids[index]!]
    update.reset()
    reorder.mutate(ids)
  }

  const toggle = (part: PartSummary, isActive: boolean) => {
    reorder.reset()
    update.mutate({ id: part.id, isActive })
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="파트 관리"
        description="공개한 파트만 가입 신청의 선택창에 나와요. 단원이 없는 파트만 삭제할 수 있고, 쓰지 않으면 비공개로 바꿔요."
        action={
          <Button
            variant="outline"
            className="w-full md:w-auto"
            onClick={() => setDialog({ part: null })}
          >
            + 파트 추가
          </Button>
        }
      />

      {actionError && (
        <p role="alert" className="px-5 pb-3 text-label text-destructive">
          {messageOf(actionError)}
        </p>
      )}

      {isPending && (
        <p className="px-5 text-label text-muted-foreground">불러오는 중이에요</p>
      )}
      {isError && (
        <div className="flex flex-col items-start gap-3 px-5">
          <p role="alert" className="text-label text-destructive">
            파트 목록을 불러오지 못했어요.
          </p>
          <Button variant="outline" onClick={() => void refetch()}>
            다시 불러오기
          </Button>
        </div>
      )}

      {parts && (
        <>
          <ul aria-label="파트 목록" className="border-t border-border md:hidden">
            {parts.map((part, index) => (
              <li
                key={part.id}
                className="flex min-h-16 items-center border-b border-border pr-5 pl-2"
              >
                <div className="flex shrink-0">
                  <MoveButtons
                    index={index}
                    last={parts.length - 1}
                    name={part.name}
                    disabled={busy}
                    onMove={move}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setDialog({ part })}
                  className="min-h-16 min-w-0 flex-1 px-2 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                >
                  <span
                    className={cn(
                      'block truncate text-body font-bold',
                      !part.isActive && 'text-muted-foreground',
                    )}
                  >
                    {part.name}
                  </span>
                  <span className="block text-caption text-muted-foreground">
                    {part.section ? `${PART_SECTION_LABEL[part.section]} · ` : ''}
                    {part.abbreviation ? `${part.abbreviation} · ` : ''}단원 {part.memberCount}명 ·{' '}
                    {part.isActive ? '공개' : '비공개 (가입 신청에 안 보여요)'}
                  </span>
                </button>
                <Switch
                  aria-label={`${part.name} 가입 신청에 공개`}
                  checked={part.isActive}
                  disabled={busy}
                  onCheckedChange={(checked) => toggle(part, checked)}
                />
              </li>
            ))}
          </ul>

          <div className="hidden md:block">
            <table className="w-full border-collapse border-t border-border">
              <thead>
                <tr className="text-left text-caption font-semibold text-muted-foreground">
                  <th scope="col" className="w-28 border-b border-border px-4 py-2.5">
                    순서
                  </th>
                  <th scope="col" className="border-b border-border px-4 py-2.5">
                    파트
                  </th>
                  <th scope="col" className="w-36 border-b border-border px-4 py-2.5">
                    악기군
                  </th>
                  <th scope="col" className="w-24 border-b border-border px-4 py-2.5">
                    단원
                  </th>
                  <th scope="col" className="w-40 border-b border-border px-4 py-2.5">
                    공개
                  </th>
                  <th scope="col" className="w-24 border-b border-border px-4 py-2.5">
                    <span className="sr-only">수정</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {parts.map((part, index) => (
                  <tr key={part.id}>
                    <td className="border-b border-border px-4 py-1">
                      <span className="flex items-center gap-1">
                        <MoveButtons
                          index={index}
                          last={parts.length - 1}
                          name={part.name}
                          disabled={busy}
                          onMove={move}
                        />
                        <span className="w-5 text-center text-caption text-muted-foreground">
                          {index + 1}
                        </span>
                      </span>
                    </td>
                    <td
                      className={cn(
                        'border-b border-border px-4 text-body font-bold',
                        !part.isActive && 'text-muted-foreground',
                      )}
                    >
                      {part.name}
                      {part.abbreviation && (
                        <span className="ml-2 text-caption font-normal text-muted-foreground">{part.abbreviation}</span>
                      )}
                    </td>
                    <td className="border-b border-border px-4 text-label font-normal text-muted-foreground">
                      {part.section ? PART_SECTION_LABEL[part.section] : '—'}
                    </td>
                    <td className="border-b border-border px-4 text-label font-normal text-muted-foreground">
                      {part.memberCount}명
                    </td>
                    <td className="border-b border-border px-4">
                      <span className="flex items-center gap-3 text-label font-normal">
                        <Switch
                          aria-label={`${part.name} 가입 신청에 공개`}
                          checked={part.isActive}
                          disabled={busy}
                          onCheckedChange={(checked) => toggle(part, checked)}
                        />
                        {part.isActive ? '공개' : '비공개'}
                      </span>
                    </td>
                    <td className="border-b border-border px-4 text-right">
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => setDialog({ part })}
                      >
                        수정
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <QuickAdd />
          </div>
        </>
      )}

      {dialog && (
        <PartDialog
          key={dialog.part?.id ?? 'new'}
          part={dialog.part}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}

function MoveButtons({
  index,
  last,
  name,
  disabled,
  onMove,
}: {
  index: number
  last: number
  name: string
  disabled: boolean
  onMove: (index: number, delta: -1 | 1) => void
}) {
  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`${name} 위로 옮기기`}
        disabled={disabled || index === 0}
        onClick={() => onMove(index, -1)}
      >
        <ChevronUp aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`${name} 아래로 옮기기`}
        disabled={disabled || index === last}
        onClick={() => onMove(index, 1)}
      >
        <ChevronDown aria-hidden />
      </Button>
    </>
  )
}

/** PC 표 아래의 빠른 추가. 모바일은 위의 "+ 파트 추가" 시트를 쓴다. */
function QuickAdd() {
  const create = useCreatePart()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const parsed = createPartSchema.safeParse({ name })
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? null)
    setError(null)
    create.mutate(parsed.data, {
      onSuccess: () => setName(''),
      onError: (e) => setError(messageOf(e)),
    })
  }

  return (
    <form
      onSubmit={submit}
      className="mt-5 flex flex-col gap-2 border border-dashed border-input p-3"
    >
      <div className="flex gap-3">
        <Input
          aria-label="새 파트 이름"
          placeholder="새 파트 이름"
          value={name}
          aria-invalid={error ? true : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        <Button type="submit" variant="outline" disabled={create.isPending}>
          추가
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-caption text-destructive">
          {error}
        </p>
      )}
    </form>
  )
}

/** 파트 추가와 수정을 같은 시트로 한다. part가 없으면 추가. */
function PartDialog({
  part,
  onClose,
}: {
  part: PartSummary | null
  onClose: () => void
}) {
  const create = useCreatePart()
  const update = useUpdatePart()
  const remove = useDeletePart()
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [name, setName] = useState(part?.name ?? '')
  const [isActive, setIsActive] = useState(part?.isActive ?? true)
  const [section, setSection] = useState<PartSection | null>(part?.section ?? null)
  const [abbreviation, setAbbreviation] = useState(part?.abbreviation ?? '')
  const [error, setError] = useState<string | null>(null)
  const pending = create.isPending || update.isPending || remove.isPending

  const confirmDelete = () => {
    if (!part) return
    remove.mutate(part.id, {
      onSuccess: onClose,
      onError: (e) => {
        setConfirmingDelete(false)
        setError(messageOf(e))
      },
    })
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const parsed = createPartSchema.safeParse({ name, section, abbreviation })
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? null)
    setError(null)
    const handlers = {
      onSuccess: onClose,
      onError: (e: unknown) => setError(messageOf(e)),
    }
    if (!part) return create.mutate(parsed.data, handlers)
    const changes = {
      id: part.id,
      ...(parsed.data.name !== part.name && { name: parsed.data.name }),
      ...(isActive !== part.isActive && { isActive }),
      ...(section !== part.section && { section }),
      ...(parsed.data.abbreviation !== part.abbreviation && { abbreviation: parsed.data.abbreviation }),
    }
    // 바뀐 것이 없으면 서버에 보내지 않고 닫는다.
    if (Object.keys(changes).length === 1) return onClose()
    update.mutate(changes, handlers)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogTitle>{part ? '파트 수정' : '파트 추가'}</DialogTitle>
          <label className="flex flex-col gap-1.5 text-label">
            <span>
              파트 이름 <span className="font-normal text-muted-foreground">(필수)</span>
            </span>
            <Input
              autoFocus
              value={name}
              aria-invalid={error ? true : undefined}
              onChange={(event) => setName(event.target.value)}
            />
          </label>

          <label className="flex flex-col gap-1.5 text-label">
            <span>
              약어 <span className="font-normal text-muted-foreground">(선택)</span>
            </span>
            <Input value={abbreviation} onChange={(event) => setAbbreviation(event.target.value)} />
            <span className="text-caption font-normal text-muted-foreground">
              참석 명단에서 이름 옆에 붙어요. 예: Fl, Tpt
            </span>
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-label">
              악기군 <span className="font-normal text-muted-foreground">(선택)</span>
            </span>
            <Select
              value={section ?? 'NONE'}
              items={{ NONE: '지정 안 함', ...PART_SECTION_LABEL }}
              onValueChange={(value) => setSection(value === 'NONE' ? null : (value as PartSection))}
            >
              <SelectTrigger aria-label="악기군">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">지정 안 함</SelectItem>
                {PART_SECTIONS.map((key) => (
                  <SelectItem key={key} value={key}>
                    {PART_SECTION_LABEL[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <DialogDescription>단원 등록에서 파트를 악기군별로 묶어 보여 줘요.</DialogDescription>
          </div>

          {part && (
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-label">가입 신청에 공개</p>
                <DialogDescription>
                  끄면 새 신청자에게 보이지 않아요. 기존 단원은 그대로예요.
                </DialogDescription>
              </div>
              <Switch
                aria-label="가입 신청에 공개"
                checked={isActive}
                onCheckedChange={setIsActive}
              />
            </div>
          )}

          {error && (
            <p role="alert" className="text-caption text-destructive">
              {error}
            </p>
          )}
          {part && !confirmingDelete && (
            <div className="flex flex-col items-start gap-2 border-t border-border pt-4">
              <p className="text-caption text-muted-foreground">
                단원이 한 명도 없는 파트만 삭제할 수 있어요. 쓰지 않으면 비공개로 바꿔 주세요.
              </p>
              <Button type="button" variant="destructive" size="sm" onClick={() => setConfirmingDelete(true)}>
                파트 삭제하기
              </Button>
            </div>
          )}

          {part && confirmingDelete ? (
            <div role="alertdialog" aria-label="파트 삭제 확인" className="flex flex-col gap-3 border border-destructive p-3">
              <p className="text-label">{part.name} 파트를 삭제할까요?</p>
              <p className="text-caption text-muted-foreground">삭제하면 되돌릴 수 없어요.</p>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setConfirmingDelete(false)}>
                  취소하기
                </Button>
                <Button type="button" variant="destructive" disabled={pending} onClick={confirmDelete}>
                  삭제하기
                </Button>
              </div>
            </div>
          ) : (
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                취소
              </Button>
              <Button type="submit" disabled={pending}>
                {part ? '저장하기' : '추가하기'}
              </Button>
            </DialogFooter>
          )}
        </form>
      </DialogContent>
    </Dialog>
  )
}
