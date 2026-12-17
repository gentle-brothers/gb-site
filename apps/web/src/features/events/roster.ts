import { PART_SECTION_LABEL, PART_SECTIONS, type VoteRoster } from '@gentle-brothers/shared'

type Member = VoteRoster['members'][number]

/**
 * 명단을 파트(금관, 목관, 현악 등)로 묶고 그 안을 악기로 나눈다.
 * 파트를 정하지 않은 악기와 악기가 없는 단원은 '기타'다.
 */
export function bySection<M extends { partId: string | null }>({ parts, members }: { parts: VoteRoster['parts']; members: M[] }) {
  const known = new Set(parts.map((p) => p.id))
  return [...PART_SECTIONS, null]
    .map((section) => {
      const instruments = parts
        .filter((p) => p.section === section)
        .map((part) => ({ ...part, members: members.filter((m) => m.partId === part.id) }))
      if (section === null) {
        const rest = members.filter((m) => !m.partId || !known.has(m.partId))
        if (rest.length) {
          instruments.push({ id: 'none', name: '악기 미지정', abbreviation: null, section: null, members: rest })
        }
      }
      return {
        name: section ? PART_SECTION_LABEL[section] : '기타',
        instruments,
        members: instruments.flatMap((i) => i.members),
      }
    })
    .filter((s) => s.members.length > 0)
}

export const attending = (members: Member[]) => members.filter((m) => m.response === 'ATTEND')
