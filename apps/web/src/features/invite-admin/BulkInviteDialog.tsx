import { useEffect, useRef, useState, type ClipboardEvent } from 'react'
import { X } from 'lucide-react'
import { BULK_MAX_ROWS, NAME_MAX_LENGTH, type InviteBulkRow, type InviteDto, type MemberType } from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { inviteMany } from './api'
import { SHEET_ON_MOBILE } from './dialogClass'
import { useInviteMany } from './hooks'
import { MemberTypeToggle } from './MemberTypeToggle'
import { copyInvite } from './message'
import { PartSelect, type PartSelectItem } from './PartSelect'

interface Row {
  key: number
  name: string
  partId: string
  checked: boolean
}

interface Made {
  name: string
  partName: string
  invite: InviteDto
}

const filled = (row: Row) => Boolean(row.name.trim() || row.partId)

/** 여러 명 초대. 그리드에서 이름을 적고, 골라서 파트를 한 번에 바꾼다. */
export function BulkInviteDialog({ parts, onClose }: { parts: PartSelectItem[]; onClose: () => void }) {
  const nextKey = useRef(1)
  const blank = (): Row => ({ key: nextKey.current++, name: '', partId: '', checked: false })
  const [rows, setRows] = useState<Row[]>(() => [{ key: 0, name: '', partId: '', checked: false }])
  const [memberType, setMemberType] = useState<MemberType>('NEW')
  /** 서버가 알려 준 줄별 결과. 키는 `이름|파트` */
  const [checks, setChecks] = useState<Record<string, InviteBulkRow>>({})
  const [result, setResult] = useState<{ made: Made[]; failed: string[] } | null>(null)
  const create = useInviteMany()

  const entries = rows.filter(filled)
  const keyOf = (row: Row) => `${row.name.trim()}|${row.partId}`
  const signature = entries.map(keyOf).join('\n')

  // 이미 등록된 단원인지는 서버에 묻는다. 적는 동안에는 기다렸다가 보낸다.
  useEffect(() => {
    if (!signature) return
    const lines = signature.split('\n')
    const timer = setTimeout(() => {
      inviteMany({ dryRun: true, rows: lines.map((line) => ({ name: line.split('|')[0]!, partId: line.split('|')[1]! })) })
        .then(({ rows: checked }) => setChecks(Object.fromEntries(lines.map((line, i) => [line, checked[i]!]))))
        .catch(() => undefined)
    }, 400)
    return () => clearTimeout(timer)
  }, [signature])

  /** 같은 이름과 파트가 목록 안에서 또 나오면 뒤쪽이 중복이다. */
  const statusOf = (row: Row, index: number): { bad: boolean; text: string } | null => {
    if (!filled(row)) return null
    if (!row.name.trim()) return { bad: true, text: '이름을 적어 주세요' }
    if (!row.partId) return { bad: true, text: '파트를 골라 주세요' }
    if (rows.findIndex((other) => keyOf(other) === keyOf(row)) < index) return { bad: false, text: '목록에 두 번 있어요' }
    const check = checks[keyOf(row)]
    return check && check.status !== 'OK' && check.reason !== undefined && !/목록/.test(check.reason)
      ? { bad: check.status === 'ERROR', text: check.reason }
      : null
  }
  const ready = rows.filter((row, i) => filled(row) && !statusOf(row, i)).length
  const checked = rows.filter((row) => row.checked)
  const allChecked = entries.length > 0 && checked.length === entries.length

  /** 마지막 줄은 늘 비워 둬서 바로 이어 적게 한다. */
  const update = (change: (current: Row[]) => Row[]) =>
    setRows((current) => {
      const next = change(current)
      const last = next.at(-1)
      return !last || filled(last) ? [...next, blank()] : next
    })
  const patch = (key: number, part: Partial<Row>) => update((list) => list.map((r) => (r.key === key ? { ...r, ...part } : r)))

  /** 시트에서 여러 칸을 붙여 넣으면 줄을 채운다. 둘째 칸이 파트 이름이면 파트도 고른다. */
  const paste = (event: ClipboardEvent, index: number) => {
    const text = event.clipboardData.getData('text')
    if (!/[\n\t]/.test(text.trim())) return
    event.preventDefault()
    const pasted = text
      .split(/\r?\n/)
      .map((line) => line.split('\t'))
      .filter(([name]) => name?.trim())
      .slice(0, BULK_MAX_ROWS)
    update((list) => {
      const made = pasted.map(([name, partName], i) => ({
        key: nextKey.current++,
        name: name!.trim().slice(0, NAME_MAX_LENGTH),
        partId: parts.find((p) => p.name === partName?.trim())?.id ?? list[index + i]?.partId ?? '',
        checked: false,
      }))
      return [...list.slice(0, index), ...made, ...list.slice(index + made.length)]
    })
  }

  const submit = () => {
    const sent = entries
    create.mutate(
      { memberType, rows: sent.map(({ name, partId }) => ({ name, partId })) },
      {
        onSuccess: ({ rows: done }) =>
          setResult({
            made: done.flatMap((row, i) =>
              row.invite
                ? [{ name: sent[i]!.name.trim(), partName: parts.find((p) => p.id === sent[i]!.partId)?.name ?? '', invite: row.invite }]
                : [],
            ),
            failed: done.flatMap((row, i) => (row.invite ? [] : [sent[i]!.name.trim() || '(이름 없음)'])),
          }),
      },
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className={cn(SHEET_ON_MOBILE, 'sm:max-w-2xl')}>
        {result ? (
          <>
            <DialogTitle>{result.made.length}명의 코드를 만들었어요</DialogTitle>
            <DialogDescription>
              사람마다 문구를 복사해 개인 톡으로 보내 주세요. 표에서 언제든 다시 복사할 수 있어요.
            </DialogDescription>
            {result.failed.length > 0 && (
              <p role="alert" className="text-label text-destructive">
                만들지 않은 {result.failed.length}명: {result.failed.join(', ')}
              </p>
            )}
            <ul className="max-h-[50dvh] overflow-y-auto">
              {result.made.map((made) => (
                <li key={made.invite.code} className="flex items-center gap-3 border-b border-border py-2">
                  <span className="min-w-0 flex-1">
                    <b className="block truncate">{made.name}</b>
                    <span className="text-caption text-muted-foreground">{made.partName}</span>
                  </span>
                  <b className="text-body tracking-widest">{made.invite.code}</b>
                  <Button variant="outline" size="sm" onClick={() => copyInvite(made.name, made.invite)}>
                    초대 문구 복사
                  </Button>
                </li>
              ))}
            </ul>
            <DialogClose render={<Button />}>닫기</DialogClose>
          </>
        ) : (
          <>
            <DialogTitle>일괄 초대</DialogTitle>
            <DialogDescription>
              이름을 적고 파트를 고르세요. 시트의 이름 여러 칸을 붙여 넣으면 줄이 채워져요. 코드는 7일 동안 써요.
            </DialogDescription>
            <div className="flex items-center gap-3">
              <span className="text-label">신분</span>
              <div className="w-48">
                <MemberTypeToggle value={memberType} onChange={setMemberType} />
              </div>
            </div>

            {checked.length > 0 && (
              <div className="flex items-center gap-2 border border-highlight p-2">
                <b className="mr-auto pl-1 text-label">{checked.length}명 선택</b>
                <PartSelect
                  label="선택한 사람의 파트 바꾸기"
                  placeholder="파트 바꾸기"
                  parts={parts}
                  value=""
                  onChange={(partId) => update((list) => list.map((r) => (r.checked ? { ...r, partId } : r)))}
                  className="w-36"
                />
                <Button variant="outline" onClick={() => update((list) => list.map((r) => ({ ...r, checked: false })))}>
                  선택 해제
                </Button>
              </div>
            )}

            <div className="max-h-[45dvh] overflow-y-auto border border-border">
              <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-border bg-popover px-2.5 py-2 text-caption text-muted-foreground">
                <Checkbox
                  aria-label="전체 선택"
                  checked={allChecked}
                  onCheckedChange={(on) => update((list) => list.map((r) => ({ ...r, checked: on && filled(r) })))}
                />
                <span className="w-24 md:w-36">이름</span>
                <span>파트</span>
              </div>
              {rows.map((row, index) => {
                const status = statusOf(row, index)
                return (
                  <div key={row.key} className={cn('border-b border-border px-2.5 py-1.5 last:border-b-0', row.checked && 'bg-canvas')}>
                    <div className="flex items-center gap-2">
                      <Checkbox
                        aria-label={`${row.name || index + 1} 선택`}
                        checked={row.checked}
                        disabled={!filled(row)}
                        onCheckedChange={(on) => patch(row.key, { checked: on })}
                      />
                      <Input
                        aria-label={`${index + 1}번 이름`}
                        placeholder="이름"
                        value={row.name}
                        maxLength={NAME_MAX_LENGTH}
                        className="h-11 w-24 md:w-36"
                        onChange={(event) => patch(row.key, { name: event.target.value })}
                        onPaste={(event) => paste(event, index)}
                      />
                      <PartSelect
                        label={`${index + 1}번 파트`}
                        parts={parts}
                        value={row.partId}
                        invalid={filled(row) && !row.partId}
                        onChange={(partId) => patch(row.key, { partId })}
                        className="w-36 md:w-44"
                      />
                      {status && (
                        <span className={cn('hidden flex-1 text-caption md:block', status.bad ? 'text-destructive' : 'text-muted-foreground')}>
                          {status.text}
                        </span>
                      )}
                      {filled(row) && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`${index + 1}번 줄 지우기`}
                          className="ml-auto"
                          onClick={() => update((list) => list.filter((r) => r.key !== row.key))}
                        >
                          <X aria-hidden />
                        </Button>
                      )}
                    </div>
                    {status && (
                      <p className={cn('pl-7 text-caption md:hidden', status.bad ? 'text-destructive' : 'text-muted-foreground')}>
                        {status.text}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>

            {create.isError && (
              <p role="alert" className="text-label text-destructive">
                만들지 못했어요. 잠시 뒤 다시 시도해 주세요.
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <DialogClose render={<Button variant="outline" size="lg" />}>닫기</DialogClose>
              <Button size="lg" disabled={ready === 0 || entries.length > BULK_MAX_ROWS || create.isPending} onClick={submit}>
                {ready}명 코드 만들기
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
