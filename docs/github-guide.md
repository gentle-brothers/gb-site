# GitHub 이슈 관리 가이드

이슈는 "할 일 하나", 마일스톤은 "사용자에게 보여줄 수 있는 결과 하나", Projects 보드는 "지금 누가 무엇을 하는지"를 본다.

## 마일스톤

마일스톤마다 끝나면 실제로 써볼 수 있는 결과가 나오도록 나눴다. 기한은 2~3주 단위로 잡고, 밀리면 기한을 옮기되 범위를 먼저 줄인다.

| 마일스톤 | 끝나면 되는 것 | 주요 이슈 |
| --- | --- | --- |
| M0 개발 기반 | 누구나 clone 후 바로 실행, PR마다 자동 빌드 확인 | Neon DB 연결, Prisma 기본 설정, GitHub Actions CI(빌드·린트·테스트), 브랜치 보호 |
| M1 로그인과 단원 | 카카오/구글 로그인, 가입 신청과 운영진 승인, 단원 목록 | Prisma 스키마(member, part, auth_account), 카카오 OAuth, 구글 OAuth, 계정 연결, 권한 가드, 단원 관리 화면 |
| M2 일정과 출석 | 모임 등록, 투표, 위치 기반 입장/퇴장, 점수 계산 | venue, event, vote, attendance, attendance_policy 스키마, 일정 등록 화면, 투표, 위치 판정 API, 입장/퇴장 화면, 점수 계산 로직과 테스트 |
| M3 임시 출석과 알림 | 사유 남기기, 파트장 승인, 웹 푸시 | 임시 출석 신청, 파트장 승인 화면, 운영진 상태 수정과 이력, PWA 설치 안내, 웹 푸시 구독, 10분 전·미출석 알림, Cloud Scheduler 작업 |
| M4 시범 운영 | 실제 모임에서 사용, 카톡 투표 대체 시작 | 구글 시트 단원 명단 이전, Cloud Run·정적 호스팅 배포, Sentry·Slack 알림 연결, 한 파트 시범 운영, 피드백 반영 |
| M5 악보 스토리지 | 곡·파트별 악보 업로드와 열람 | R2 연동, 곡·공연 관리, 파트별 악보 목록, 미리보기 |
| M6 운영자 기능 | 통계와 내려받기, 공연장 관리, 권한 이양 | 출석률 통계, CSV/엑셀 내보내기, 공연장 관리, 운영진 교체 기능 |

M0~M4까지가 설계 문서의 2단계(출석 MVP)이고, M5가 3단계, M6이 4단계다.

## 라벨

종류, 영역, 우선순위 세 가지만 쓴다. 진행 상태는 라벨이 아니라 Projects 보드의 Status로 관리한다.

| 그룹 | 라벨 | 용도 |
| --- | --- | --- |
| 종류 | `type: feature`, `type: bug`, `type: task`, `type: docs` | 템플릿이 자동으로 붙임 |
| 영역 | `area: web`, `area: api`, `area: shared`, `area: infra`, `area: design` | 담당자 배분, 검색 |
| 우선순위 | `P0` 지금 막힘, `P1` 이번 마일스톤, `P2` 나중에 | 정렬 기준 |
| 기타 | `good first issue`, `needs-decision` | 새 팀원용, 결정이 필요한 이슈 |

## Projects 보드

Organization에서 Projects를 하나 만들고 저장소를 연결한다.

- 필드: Status(Backlog, Todo, In Progress, In Review, Done), Priority(P0/P1/P2), Size(S: 반나절, M: 1~2일, L: 3일 이상), Milestone
- 보기 3개: Board(Status별 칸반), Table(마일스톤별 묶음), Roadmap(마일스톤 기한)
- Workflows 설정에서 켤 것: Auto-add to project(저장소 새 이슈 자동 추가), Item closed → Done, Pull request merged → Done
- Size가 L이면 이슈를 쪼갠다.

## 작업 흐름

1. 이슈 생성: 템플릿 선택, 라벨과 마일스톤 지정, 완료 조건을 반드시 적는다.
2. 작업 시작: 담당자를 지정하고 Status를 In Progress로 옮긴다. 브랜치는 `feat/12-attendance-radius`처럼 이슈 번호로 만든다.
3. Claude Code에 맡길 때: "이슈 #12 읽고 작업해줘"라고 하면 `gh issue view 12`로 내용을 읽고 진행한다.
4. PR: 본문에 `Closes #12`를 적는다. CI 통과와 리뷰 1명(혼자면 셀프 리뷰) 후 Squash merge 한다.
5. 머지되면 이슈가 닫히고 보드에서 Done으로 자동 이동한다.

## 주간 정리 (15분)

- Done 칸 확인, 마일스톤 진행률 확인
- Backlog에서 다음 주 할 일을 Todo로 올림
- `needs-decision` 라벨 이슈는 운영진과 결정해서 정리

## 라벨과 마일스톤 한 번에 만들기

저장소 루트에서 `gh` CLI로 로그인한 뒤 `bash docs/github-setup.sh`를 실행한다. 기본 라벨(bug, enhancement 등)은 지운 뒤 실행하는 것을 추천한다.
