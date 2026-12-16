import { useState } from 'react'
import type { EventFormOptions } from '@gentle-brothers/shared'
import { parseDay } from '@/components/PickerCalendar'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PieceChoice, type Music } from './PiecePicker'

const dayText = (date: string) =>
  new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' }).format(parseDay(date)!)

/** 일괄 등록의 회차 하나. 직접 입력 문구와 연습곡을 이 회차만 바꿀 수 있다. */
export function BulkSession({
  date,
  title,
  text,
  onText,
  concert,
  music,
  custom,
  onMusic,
  onRemove,
  error,
}: {
  date: string
  title: string
  text: string
  /** 제목 규칙에 {직접 입력}이 없으면 생략한다. */
  onText?: (text: string) => void
  concert: EventFormOptions['concert']
  music: Music
  /** 공통 설정과 다르게 정한 회차 */
  custom: boolean
  /** null이면 공통 설정으로 되돌린다. */
  onMusic: (music: Music | null) => void
  onRemove: () => void
  error?: string
}) {
  const [open, setOpen] = useState(false)
  const day = dayText(date)
  const summary = music.runThrough
    ? '런쓰루 (전체 곡)'
    : concert?.pieces
        .filter((piece) => music.pieceIds.includes(piece.id))
        .map((piece) => piece.title)
        .join(', ') || '곡을 골라 주세요'

  return (
    <li className="flex flex-col gap-2 border border-border bg-card p-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-caption font-semibold text-highlight-text">{day}</p>
          <p className="text-body font-bold break-words">{title}</p>
        </div>
        <Button type="button" variant="ghost" size="icon" aria-label={`${day} 빼기`} onClick={onRemove}>
          ✕
        </Button>
      </div>
      {onText && (
        <Input
          className="h-11"
          aria-label={`${day} 직접 입력`}
          placeholder="직접 입력 (선택)"
          value={text}
          onChange={(e) => onText(e.target.value)}
        />
      )}
      {concert && (
        <>
          <Button
            type="button"
            variant="outline"
            aria-label={`${day} 연습곡: ${summary}`}
            aria-expanded={open}
            className="h-11 w-full justify-between font-normal"
            onClick={() => setOpen(!open)}
          >
            <span className="truncate">{summary}</span>
            <span aria-hidden className="text-muted-foreground">{open ? '▴' : '▾'}</span>
          </Button>
          {open && (
            <div className="flex flex-col gap-3 border border-border p-3">
              <PieceChoice concert={concert} value={music} onChange={onMusic} />
              {custom && (
                <Button type="button" variant="ghost" className="self-start" onClick={() => onMusic(null)}>
                  공통 연습곡으로 되돌리기
                </Button>
              )}
            </div>
          )}
        </>
      )}
      {error && <FieldError>{error}</FieldError>}
    </li>
  )
}
