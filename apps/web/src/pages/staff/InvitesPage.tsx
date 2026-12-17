import { useState } from 'react'
import { InviteStatus, type InviteDto, type InviteListItem } from '@gentle-brothers/shared'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { toast } from '@/components/ui/toast'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { BulkInviteDialog } from '@/features/invite-admin/BulkInviteDialog'
import { CodeView } from '@/features/invite-admin/CodeView'
import { SHEET_ON_MOBILE } from '@/features/invite-admin/dialogClass'
import { useInvites, useIssueInvite, useIssueMissing } from '@/features/invite-admin/hooks'
import { InviteDialog } from '@/features/invite-admin/InviteDialog'
import { copyInvite, remaining } from '@/features/invite-admin/message'
import { PartSelect } from '@/features/invite-admin/PartSelect'
import { usePartOptions } from '@/features/parts/hooks'

const STATUS: Record<InviteStatus, { label: string; tone: string; issue: string }> = {
  PENDING: { label: '가입 대기', tone: 'border-highlight text-highlight-text', issue: '재발급' },
  EXPIRED: { label: '만료', tone: 'border-destructive text-destructive', issue: '재발급' },
  NOT_ISSUED: { label: '미발급', tone: 'border-input text-muted-foreground', issue: '코드 만들기' },
  JOINED: { label: '가입 완료', tone: 'border-status-present text-status-present', issue: '계정 다시 연결' },
}

const StatusBadge = ({ status }: { status: InviteStatus }) => (
  <Badge variant="outline" className={STATUS[status].tone}>
    {STATUS[status].label}
  </Badge>
)

function Actions({ item, pending, onIssue }: { item: InviteListItem; pending: boolean; onIssue: () => void }) {
  if (item.restricted) return <span className="text-caption text-muted-foreground">관리자만 발급해요</span>
  return (
    <div className="flex justify-end gap-1.5">
      {item.code && item.expiresAt && (
        <Button variant="outline" size="sm" onClick={() => copyInvite(item.name, { code: item.code!, expiresAt: item.expiresAt! })}>
          초대 문구 복사
        </Button>
      )}
      <Button variant="outline" size="sm" disabled={pending} onClick={onIssue}>
        {STATUS[item.status].issue}
      </Button>
    </div>
  )
}

/** 초대 코드 관리 (ST-01) */
export function InvitesPage() {
  const invites = useInvites()
  const parts = usePartOptions()
  const issue = useIssueInvite()
  const issueMissing = useIssueMissing()
  const [status, setStatus] = useState<InviteStatus | 'ALL'>('ALL')
  const [partId, setPartId] = useState('')
  const [open, setOpen] = useState<'one' | 'bulk' | null>(null)
  const [made, setMade] = useState<{ name: string; invite: InviteDto } | null>(null)

  const all = invites.data ?? []
  const partName = parts.data?.find((p) => p.id === partId)?.name
  const inPart = partName ? all.filter((i) => i.partName === partName) : all
  const items = status === 'ALL' ? inPart : inPart.filter((i) => i.status === status)
  const count = (value: InviteStatus) => inPart.filter((i) => i.status === value).length
  // 서버의 일괄 발급과 같은 대상: 로그인 수단도 유효한 코드도 없는 단원
  const missing = all.filter((i) => !i.restricted && (i.status === 'NOT_ISSUED' || i.status === 'EXPIRED')).length

  const issueFor = (item: InviteListItem) =>
    issue.mutate(item.memberId, {
      onSuccess: (invite) => setMade({ name: item.name, invite }),
      onError: () => toast.add({ title: '코드를 만들지 못했어요. 다시 눌러 주세요.', priority: 'high' }),
    })

  return (
    <div className="mx-auto w-full max-w-5xl">
      <PageHeader
        title="초대 코드"
        description="단원을 초대하고 가입 현황을 확인해요."
        action={
          <div className="grid grid-cols-2 gap-2 md:flex">
            <Button variant="outline" onClick={() => setOpen('bulk')}>
              일괄 초대
            </Button>
            <Button onClick={() => setOpen('one')}>초대하기</Button>
          </div>
        }
      />
      <div className="flex flex-col gap-3 px-5 pb-10 md:px-0">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <ToggleGroup
            variant="outline"
            spacing={1.5}
            aria-label="상태"
            className="flex-wrap justify-start"
            value={[status]}
            onValueChange={(value) => value[0] && setStatus(value[0] as InviteStatus | 'ALL')}
          >
            <ToggleGroupItem value="ALL">전체 {inPart.length}</ToggleGroupItem>
            {(Object.keys(STATUS) as InviteStatus[]).map((key) => (
              <ToggleGroupItem key={key} value={key}>
                {STATUS[key].label} {count(key)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="flex flex-wrap gap-2">
            <PartSelect
              label="파트 거르기"
              parts={[{ id: 'all', name: '전체 파트' }, ...(parts.data ?? [])]}
              value={partId || 'all'}
              onChange={(value) => setPartId(value === 'all' ? '' : value)}
              className="w-40"
            />
            {missing > 0 && (
              <Button
                variant="outline"
                disabled={issueMissing.isPending}
                onClick={() =>
                  issueMissing.mutate(undefined, {
                    onSuccess: ({ issued }) => toast.add({ title: `${issued}명의 코드를 만들었어요` }),
                    onError: () => toast.add({ title: '코드를 만들지 못했어요. 다시 눌러 주세요.', priority: 'high' }),
                  })
                }
              >
                코드 없는 {missing}명에게 만들기
              </Button>
            )}
          </div>
        </div>

        {invites.isPending && <p className="text-label text-muted-foreground">불러오는 중이에요</p>}
        {invites.isError && (
          <p role="alert" className="text-label text-destructive">
            불러오지 못했어요. 새로고침해 주세요.
          </p>
        )}
        {invites.data && items.length === 0 && (
          <p className="border border-border bg-card p-4 text-label text-muted-foreground">해당하는 단원이 없어요.</p>
        )}

        {items.length > 0 && (
          <>
            <div className="hidden border border-border bg-card md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>이름</TableHead>
                    <TableHead>파트</TableHead>
                    <TableHead>코드</TableHead>
                    <TableHead>남은 시간</TableHead>
                    <TableHead>상태</TableHead>
                    <TableHead>
                      <span className="sr-only">작업</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.memberId}>
                      <TableCell className="font-bold">{item.name}</TableCell>
                      <TableCell>{item.partName ?? '-'}</TableCell>
                      <TableCell className="text-body font-bold tracking-widest">{item.code ?? '-'}</TableCell>
                      <TableCell>{item.code && item.expiresAt ? remaining(item.expiresAt) : '-'}</TableCell>
                      <TableCell>
                        <StatusBadge status={item.status} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Actions item={item} pending={issue.isPending} onIssue={() => issueFor(item)} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="flex flex-col gap-3 md:hidden">
              {items.map((item) => (
                <li key={item.memberId} className="flex flex-col gap-2 border border-border bg-card px-4 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      <b className="text-body">{item.name}</b>{' '}
                      <span className="text-caption text-muted-foreground">{item.partName}</span>
                    </span>
                    <StatusBadge status={item.status} />
                  </div>
                  {item.code && item.expiresAt && (
                    <div className="flex items-center justify-between">
                      <b className="text-body tracking-widest">{item.code}</b>
                      <span className="text-caption text-muted-foreground">{remaining(item.expiresAt)}</span>
                    </div>
                  )}
                  <Actions item={item} pending={issue.isPending} onIssue={() => issueFor(item)} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {open === 'one' && <InviteDialog parts={parts.data ?? []} onClose={() => setOpen(null)} />}
      {open === 'bulk' && <BulkInviteDialog parts={parts.data ?? []} onClose={() => setOpen(null)} />}
      {made && (
        <Dialog open onOpenChange={(value) => !value && setMade(null)}>
          <DialogContent showCloseButton={false} className={SHEET_ON_MOBILE}>
            <CodeView {...made} />
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
