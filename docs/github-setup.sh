#!/usr/bin/env bash
# 라벨과 마일스톤을 한 번에 만든다. 저장소 루트에서 실행: bash docs/github-setup.sh
# 이미 있는 라벨은 --force로 색과 설명만 갱신한다.
set -euo pipefail

label() { gh label create "$1" --color "$2" --description "$3" --force; }

label "type: feature" "1f6feb" "새 기능, 기능 개선"
label "type: bug"     "d73a4a" "의도와 다르게 동작"
label "type: task"    "6e7781" "설정, 리팩터링, 인프라"
label "type: docs"    "0e8a16" "문서"

label "area: web"     "c5def5" "프론트엔드"
label "area: api"     "bfd4f2" "백엔드"
label "area: shared"  "d4c5f9" "공유 타입"
label "area: infra"   "fef2c0" "배포, CI, DB 운영"
label "area: design"  "f9d0c4" "디자인, UI"

label "P0" "b60205" "지금 막힘, 바로 처리"
label "P1" "e99695" "이번 마일스톤"
label "P2" "f3e9e9" "나중에"

label "good first issue" "7057ff" "새 팀원이 시작하기 좋은 이슈"
label "needs-decision"   "fbca04" "운영진 결정 필요"

milestone() {
  gh api "repos/{owner}/{repo}/milestones" -f title="$1" -f description="$2" >/dev/null \
    && echo "milestone: $1" || echo "skip (exists?): $1"
}

milestone "M0 개발 기반"        "clone 후 바로 실행, PR마다 CI"
milestone "M1 로그인과 단원"     "카카오/구글 로그인, 가입 승인, 단원 관리"
milestone "M2 일정과 출석"       "모임 등록, 투표, 위치 기반 입장/퇴장, 점수"
milestone "M3 임시 출석과 알림"   "사유 신청, 파트장 승인, 웹 푸시"
milestone "M4 시범 운영"         "시트 이전, 배포, 모니터링, 시범 운영"
milestone "M5 악보 스토리지"      "곡/파트별 악보 업로드와 열람"
milestone "M6 운영자 기능"        "통계, 내보내기, 공연장, 권한 이양"

echo "완료. 기한은 GitHub의 Milestones 화면에서 지정하세요."
