import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BULK_MAX_ROWS,
  bulkTemplateCsv,
  parseDelimited,
  rowsFromCells,
  toCsv,
  type BulkRegisterResponse,
  type BulkRowResult,
} from '@gentle-brothers/shared'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { useBulkRegister } from './hooks'
import { downloadCsv, readCsvFile } from './readFile'

const PREVIEW_DELAY_MS = 500

const statusText = (row: BulkRowResult) =>
  row.status === 'OK'
    ? `정상${row.note ? ` · ${row.note}` : ''}`
    : row.status === 'DUPLICATE'
      ? `중복: ${row.reason}`
      : `오류: ${row.reason}`

const statusTone = (row: BulkRowResult) =>
  row.status === 'ERROR'
    ? 'text-destructive'
    : row.status === 'DUPLICATE'
      ? 'text-muted-foreground'
      : ''

/** 결과 파일. 연락처(전화번호, 카카오톡 ID)는 넣지 않는다. */
const resultCsv = (rows: BulkRowResult[]) =>
  toCsv([
    ['행', '이름', '파트', '입단년월', '신분', '직책', '출석일 수', '결과', '이유'],
    ...rows.map((r) => [
      String(r.index),
      r.name,
      r.partName,
      r.joinedAt,
      r.memberType,
      r.position,
      String(r.attendanceCount),
      r.status === 'OK' ? '정상' : r.status === 'DUPLICATE' ? '중복' : '오류',
      r.reason ?? r.note ?? '',
    ]),
  ])

/** 단원 일괄 등록 (ST-12). 붙여넣기(웹)와 CSV 파일(웹, 모바일)을 읽어 미리보고 등록한다. */
export function BulkForm() {
  const bulk = useBulkRegister()
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [preview, setPreview] = useState<BulkRegisterResponse | null>(null)
  const [done, setDone] = useState<BulkRegisterResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const requestId = useRef(0)

  const rows = useMemo(() => rowsFromCells(parseDelimited(text)), [text])
  const tooMany = rows.length > BULK_MAX_ROWS

  // 입력이 멈추면 저장하지 않는 미리보기를 서버에 요청한다. 늦게 온 이전 응답은 버린다.
  useEffect(() => {
    const id = ++requestId.current
    if (rows.length === 0 || tooMany) return
    const timer = setTimeout(() => {
      setError(null)
      bulk.mutate(
        { rows, dryRun: true },
        {
          onSuccess: (data) => id === requestId.current && setPreview(data),
          onError: () =>
            id === requestId.current && setError('미리보기를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.'),
        },
      )
    }, PREVIEW_DELAY_MS)
    return () => clearTimeout(timer)
    // bulk는 매 렌더 새 객체라 의존성에서 뺀다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, tooMany])

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setFileError(null)
    if (file.size > 1024 * 1024) return setFileError('파일이 너무 커요. 1MB 이하의 CSV를 올려 주세요.')
    try {
      setText(await readCsvFile(file))
      setFileName(file.name)
      setDone(null)
    } catch {
      setFileError('파일을 읽지 못했어요.')
    }
  }

  const submit = () => {
    setError(null)
    bulk.mutate(
      { rows, dryRun: false },
      {
        onSuccess: (data) => {
          setDone(data)
          setPreview(null)
          setText('')
          setFileName(null)
        },
        onError: () => setError('등록하지 못했어요. 잠시 뒤 다시 시도해 주세요.'),
      },
    )
  }

  // 입력을 비우거나 한도를 넘기면 이전 미리보기는 숨긴다.
  const shown = done ?? (rows.length > 0 && !tooMany ? preview : null)

  return (
    <div className="flex flex-col gap-6 px-5 pb-10">
      <section aria-label="붙여넣기 또는 파일" className="flex flex-col gap-3">
        <h2 className="text-caption font-semibold text-muted-foreground">
          1. 붙여넣기 또는 파일
        </h2>
        <Textarea
          aria-label="붙여넣기"
          className="hidden whitespace-pre font-mono md:block"
          placeholder={'이름\t파트\t입단년월\t신분\t직책\t카카오톡 ID\t전화번호\t출석일\n홍길동\t첼로\t2023-03\t정단원\t단원\t\t\t2024-03-09, 2024-03-16'}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setFileName(null)
            setDone(null)
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            nativeButton={false}
            render={<label htmlFor="bulk-file" className="cursor-pointer" />}
          >
            CSV 파일 선택
          </Button>
          <input
            id="bulk-file"
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/plain"
            className="sr-only"
            onChange={(event) => {
              void onFile(event.target.files?.[0])
              event.target.value = ''
            }}
          />
          <Button
            type="button"
            variant="ghost"
            onClick={() => downloadCsv('단원-일괄등록-양식.csv', bulkTemplateCsv())}
          >
            양식 받기
          </Button>
          {fileName && (
            <span className="text-caption text-muted-foreground">
              {fileName} · {rows.length}행 읽음
            </span>
          )}
        </div>
        <p className="text-caption text-muted-foreground">
          열 순서: 이름, 파트, 입단년월(2023-03), 신분, 직책, 카카오톡 ID, 전화번호, 출석일. 파트는 등록된 파트 이름과 같아야 해요.
          출석일은 쉼표로 나눠요. 한 번에 최대 {BULK_MAX_ROWS}명까지 등록할 수 있어요.
        </p>
        {fileError && <p role="alert" className="text-caption text-destructive">{fileError}</p>}
        {tooMany && (
          <p role="alert" className="text-caption text-destructive">
            {rows.length}행을 읽었어요. 한 번에 {BULK_MAX_ROWS}행까지 등록할 수 있으니 나눠서 올려 주세요.
          </p>
        )}
      </section>

      {error && <p role="alert" className="text-label text-destructive">{error}</p>}

      {shown && (
        <section aria-label="미리보기" className="flex flex-col gap-4">
          <h2 className="text-caption font-semibold text-muted-foreground">
            {done ? '등록 결과' : '2. 미리보기'}
          </h2>
          {done && (
            <p role="status" className="text-label text-highlight-text">
              {done.summary.ok}명을 등록했어요.
            </p>
          )}
          <dl className="flex gap-8">
            <Summary label={done ? '등록' : '등록 예정'} value={shown.summary.ok} />
            <Summary label="건너뜀 (중복)" value={shown.summary.duplicate} />
            <Summary label="오류" value={shown.summary.error} tone={shown.summary.error > 0 ? 'error' : undefined} />
          </dl>

          <ul aria-label="행별 결과" className="border-t border-border md:hidden">
            {shown.rows.map((row) => (
              <li key={row.index} className="flex items-center gap-3 border-b border-border py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-bold">{row.name || '(이름 없음)'}</p>
                  <p className="truncate text-caption text-muted-foreground">
                    {[row.partName, row.joinedAt, row.memberType].filter(Boolean).join(' · ')}
                  </p>
                  {(row.reason || row.note) && (
                    <p className={cn('text-caption', statusTone(row) || 'text-muted-foreground')}>
                      {row.reason ?? row.note}
                    </p>
                  )}
                </div>
                <span className={cn('shrink-0 text-caption font-semibold', statusTone(row))}>
                  {row.status === 'OK' ? '정상' : row.status === 'DUPLICATE' ? '중복' : '오류'}
                </span>
              </li>
            ))}
          </ul>

          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>이름</TableHead>
                  <TableHead>파트</TableHead>
                  <TableHead>입단년월</TableHead>
                  <TableHead>신분</TableHead>
                  <TableHead>직책</TableHead>
                  <TableHead>출석일</TableHead>
                  <TableHead>결과</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.rows.map((row) => (
                  <TableRow key={row.index}>
                    <TableCell className="text-muted-foreground">{row.index}</TableCell>
                    <TableCell className="font-bold">{row.name || '—'}</TableCell>
                    <TableCell>{row.partName || '—'}</TableCell>
                    <TableCell>{row.joinedAt || '—'}</TableCell>
                    <TableCell>{row.memberType || '—'}</TableCell>
                    <TableCell>{row.position || '—'}</TableCell>
                    <TableCell>{row.attendanceCount > 0 ? `${row.attendanceCount}건` : '—'}</TableCell>
                    <TableCell className={statusTone(row)}>{statusText(row)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <p className="text-caption text-muted-foreground">오류와 중복 행은 제외하고 등록해요.</p>
          <div className="flex flex-col gap-2 md:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={() => downloadCsv('단원-일괄등록-결과.csv', resultCsv(shown.rows))}
            >
              결과 내려받기
            </Button>
            {!done && (
              <Button
                type="button"
                size="lg"
                className="md:min-w-48"
                disabled={bulk.isPending || shown.summary.ok === 0}
                onClick={submit}
              >
                정상 {shown.summary.ok}명 등록하기
              </Button>
            )}
          </div>
        </section>
      )}
    </div>
  )
}

function Summary({ label, value, tone }: { label: string; value: number; tone?: 'error' }) {
  return (
    <div>
      <dd className={cn('text-title', tone === 'error' && 'text-destructive')}>{value}</dd>
      <dt className="text-caption text-muted-foreground">{label}</dt>
    </div>
  )
}
