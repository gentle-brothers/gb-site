import { useEffect } from 'react'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import TextAlign from '@tiptap/extension-text-align'
import { Color } from '@tiptap/extension-color'
import { TextStyle } from '@tiptap/extension-text-style'
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BoldIcon,
  Heading2Icon,
  ItalicIcon,
  ListIcon,
  ListOrderedIcon,
  PaletteIcon,
  StrikethroughIcon,
  TableIcon,
  UnderlineIcon,
} from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Toggle } from '@/components/ui/toggle'
import { Button } from '@/components/ui/button'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { cn } from '@/lib/utils'

const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent)

/** 단축키를 OS에 맞는 표기로 바꾼다. Mod는 맥에서 ⌘, 그 밖에서 Ctrl이다. */
function keys(shortcut: string, mac = isMac) {
  const map: Record<string, string> = mac
    ? { Mod: '⌘', Shift: '⇧', Alt: '⌥' }
    : { Mod: 'Ctrl', Shift: 'Shift', Alt: 'Alt' }
  const parts = shortcut.split('+').map((k) => map[k] ?? k.toUpperCase())
  return mac ? parts.join('') : parts.join('+')
}

/**
 * 글자색 후보. 글에 저장되는 값이라 테마 토큰이 아니라 고정 색을 쓴다.
 * 서버가 `#rrggbb`만 허용한다(post-body.ts).
 */
const COLORS = [
  { name: '네이비', value: '#14284b' },
  { name: '파랑', value: '#2f5fa3' },
  { name: '빨강', value: '#b3261e' },
  { name: '초록', value: '#1e7a4f' },
  { name: '주황', value: '#b45309' },
  { name: '회색', value: '#576278' },
]

const extensions = [
  // 링크와 코드는 쓰지 않는다. 서버가 허용하는 서식만 둔다.
  StarterKit.configure({ heading: { levels: [2, 3] }, link: false, code: false, codeBlock: false }),
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  TextStyle,
  Color,
  Table,
  TableRow,
  TableHeader,
  TableCell,
]

function Tool({
  label,
  shortcut,
  pressed,
  onPress,
  disabled,
  children,
}: {
  label: string
  /** 예: Mod+B. 마우스를 쓰는 PC에서만 보여 준다. */
  shortcut?: string
  pressed?: boolean
  onPress: () => void
  disabled?: boolean
  children: React.ReactNode
}) {
  const desktop = useMediaQuery('(hover: hover) and (pointer: fine)')
  const hint = shortcut && desktop ? `${label} (${keys(shortcut)})` : label
  return (
    <Toggle
      aria-label={label}
      aria-keyshortcuts={shortcut?.replace('Mod', 'Control')}
      title={hint}
      pressed={pressed}
      disabled={disabled}
      onPressedChange={onPress}
      className="shrink-0"
    >
      {children}
    </Toggle>
  )
}

function Toolbar({ editor }: { editor: Editor }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      h2: e.isActive('heading', { level: 2 }),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      left: e.isActive({ textAlign: 'left' }),
      center: e.isActive({ textAlign: 'center' }),
      right: e.isActive({ textAlign: 'right' }),
      inTable: e.isActive('table'),
    }),
  })
  const chain = () => editor.chain().focus()
  return (
    <div
      role="toolbar"
      aria-label="글 서식"
      className="flex flex-wrap items-center gap-1 border-b border-border p-1"
    >
      <Tool label="굵게" shortcut="Mod+B" pressed={s.bold} onPress={() => chain().toggleBold().run()}><BoldIcon /></Tool>
      <Tool label="기울임" shortcut="Mod+I" pressed={s.italic} onPress={() => chain().toggleItalic().run()}><ItalicIcon /></Tool>
      <Tool label="밑줄" shortcut="Mod+U" pressed={s.underline} onPress={() => chain().toggleUnderline().run()}><UnderlineIcon /></Tool>
      <Tool label="취소선" shortcut="Mod+Shift+S" pressed={s.strike} onPress={() => chain().toggleStrike().run()}><StrikethroughIcon /></Tool>
      <Tool label="소제목" shortcut="Mod+Alt+2" pressed={s.h2} onPress={() => chain().toggleHeading({ level: 2 }).run()}><Heading2Icon /></Tool>
      <Tool label="글머리 목록" shortcut="Mod+Shift+8" pressed={s.bullet} onPress={() => chain().toggleBulletList().run()}><ListIcon /></Tool>
      <Tool label="번호 목록" shortcut="Mod+Shift+7" pressed={s.ordered} onPress={() => chain().toggleOrderedList().run()}><ListOrderedIcon /></Tool>
      <Tool label="왼쪽 정렬" shortcut="Mod+Shift+L" pressed={s.left} onPress={() => chain().setTextAlign('left').run()}><AlignLeftIcon /></Tool>
      <Tool label="가운데 정렬" shortcut="Mod+Shift+E" pressed={s.center} onPress={() => chain().setTextAlign('center').run()}><AlignCenterIcon /></Tool>
      <Tool label="오른쪽 정렬" shortcut="Mod+Shift+R" pressed={s.right} onPress={() => chain().setTextAlign('right').run()}><AlignRightIcon /></Tool>

      <Popover>
        <PopoverTrigger
          render={<Button type="button" variant="ghost" size="icon" aria-label="글자색" title="글자색" />}
        >
          <PaletteIcon />
        </PopoverTrigger>
        <PopoverContent className="w-auto">
          <div className="flex flex-wrap gap-2" role="group" aria-label="글자색">
            <Button type="button" variant="outline" size="sm" onClick={() => chain().unsetColor().run()}>
              기본색
            </Button>
            {COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-label={c.name}
                title={c.name}
                onClick={() => chain().setColor(c.value).run()}
                className="size-11 border border-border md:size-10"
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>
        </PopoverContent>
      </Popover>

      <Tool
        label="표 넣기"
        pressed={s.inTable}
        onPress={() =>
          s.inTable ? chain().deleteTable().run() : chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
        }
      >
        <TableIcon />
      </Tool>
      {s.inTable && (
        <>
          <Button type="button" variant="outline" size="sm" onClick={() => chain().addRowAfter().run()}>행 추가</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => chain().deleteRow().run()}>행 삭제</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => chain().addColumnAfter().run()}>열 추가</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => chain().deleteColumn().run()}>열 삭제</Button>
        </>
      )}
    </div>
  )
}

/**
 * 글 본문 에디터. 값은 HTML 문자열이다. 저장할 때 서버가 허용한 서식만 남기고 정리한다.
 * 표를 넣은 상태에서 표 버튼을 다시 누르면 표가 지워진다.
 */
export function PostEditor({
  value,
  onChange,
  invalid,
  label,
}: {
  value: string
  onChange: (html: string, length: number) => void
  invalid?: boolean
  label: string
}) {
  const editor = useEditor({
    extensions,
    content: value,
    editorProps: {
      attributes: { 'aria-label': label, 'aria-multiline': 'true', role: 'textbox', class: 'post-content min-h-48 p-3' },
    },
    onUpdate: ({ editor: e }) =>
      onChange(e.isEmpty ? '' : e.getHTML(), e.getText({ blockSeparator: ' ' }).replace(/\s+/g, ' ').trim().length),
  })

  // 처음 값이 바뀌어 들어오면(수정 화면 로딩 등) 한 번만 맞춘다.
  useEffect(() => {
    if (editor && !editor.isFocused && value !== (editor.isEmpty ? '' : editor.getHTML())) {
      editor.commands.setContent(value, { emitUpdate: false })
    }
  }, [editor, value])

  if (!editor) return null
  return (
    <div
      className={cn(
        'border bg-card focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50',
        invalid ? 'border-destructive' : 'border-input',
      )}
    >
      <Toolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  )
}
