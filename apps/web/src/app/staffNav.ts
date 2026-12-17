export interface ManageItem {
  label: string
  to: string
  description: string
}

export interface ManageGroup {
  label: string
  items: ManageItem[]
}

/** 운영진 "관리" 아래 메뉴. 모바일은 관리 메뉴 화면, PC는 왼쪽 메뉴에 그대로 나온다. */
export const manageGroups: ManageGroup[] = [
  {
    label: '단원',
    items: [
      {
        label: '가입 승인',
        to: '/staff/approvals',
        description: '신청 확인, 승인, 병합, 반려',
      },
      {
        label: '단원 목록',
        to: '/staff/members',
        description: '검색, 수정, 휴단과 탈단',
      },
      {
        label: '단원 등록',
        to: '/staff/members/new',
        description: '한 명씩, CSV로 여러 명',
      },
      {
        label: '정단원 전환',
        to: '/staff/promotions',
        description: '제안 확인, 변경, 보류',
      },
      {
        label: '파트 관리',
        to: '/staff/parts',
        description: '파트 추가, 공개 여부, 순서',
      },
    ],
  },
  {
    label: '출석',
    items: [
      {
        label: '임시 출석',
        to: '/attendance-requests',
        description: '신청 확인, 승인, 반려',
      },
      {
        label: '출석 규칙',
        to: '/staff/rules',
        description: '지각 기준, 점수, 정단원 조건 횟수',
      },
    ],
  },
  {
    label: '일정 설정',
    items: [
      {
        label: '장소 관리',
        to: '/staff/venues',
        description: '연습 장소, 지도 위치, 입장 반경',
      },
      {
        label: '파트 묶음',
        to: '/staff/part-groups',
        description: '일부 파트 일정에서 고를 묶음',
      },
      {
        label: '공연 곡 관리',
        to: '/staff/concerts',
        description: '공연과 연습곡 등록, 곡 순서',
      },
    ],
  },
]

export const manageItems = manageGroups.flatMap((group) => group.items)
