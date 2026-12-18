import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'

/** 초안 문구다. 서비스를 공개하기 전에 위탁 업체와 서버 위치를 실제 값으로 확인한다.
 * 시행일과 보관 기간이 바뀌면 이 상수와 가입 화면 문구, 기획서 4.6을 함께 고친다. */
const EFFECTIVE_DATE = '2026년 12월 18일'

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: '1. 처리하는 개인정보 항목과 목적',
    body: [
      '단원 관리와 출석 확인을 위해 운영진이 이름과 파트를 등록해요. 가입할 때 카카오톡 ID를 받고, 비상 연락이 필요할 때를 위해 전화번호를 선택으로 받아요.',
      '로그인할 때는 카카오 또는 구글이 알려 주는 계정 고유번호와 이름을 받아 단원을 구분하는 데 써요. 비밀번호는 받지 않아요.',
      '출석 확인을 위해 입장과 퇴장을 누를 때의 위치(좌표)를 받아 장소와의 거리를 계산해요. 위치는 그 순간에만 쓰고, 계산한 거리만 기록으로 남겨요.',
      '전화번호는 암호화해서 저장하고 운영진만 볼 수 있어요.',
    ],
  },
  {
    title: '2. 보유 기간과 파기',
    body: [
      '탈단 후 1년이 지나면 연락처(카카오톡 ID, 전화번호)를 지워요. 출석 기록은 통계를 위해 이름만 남겨요.',
    ],
  },
  {
    title: '3. 제3자 제공',
    body: ['단원의 개인정보를 외부에 제공하지 않아요.'],
  },
  {
    title: '4. 처리 위탁과 국외 이전',
    body: [
      '서비스를 운영하기 위해 아래 업체에 개인정보 처리를 맡기고 있어요.',
      '- 데이터베이스 저장: Neon (PostgreSQL)',
      '- 서버 운영: Google Cloud (Cloud Run)',
      '- 악보 파일 저장: Cloudflare (R2)',
      '- 알림 전송: 웹 푸시를 위해 각 브라우저 제공사의 푸시 서비스',
    ],
  },
  {
    title: '5. 이용자의 권리',
    body: [
      '내 정보 화면과 운영진을 통해 언제든 내 정보를 확인하고 고칠 수 있어요. 탈단하거나 동의를 철회하고 싶으면 운영진에게 요청해 주세요.',
    ],
  },
  {
    title: '6. 안전성 확보 조치',
    body: [
      '전화번호는 암호화해 저장해요. 운영진 이상만 연락처를 볼 수 있고, 로그와 내보내기 파일에는 연락처를 넣지 않아요.',
    ],
  },
  {
    title: '7. 방침이 바뀔 때',
    body: ['항목이나 보관 기간이 바뀌면 이 페이지와 가입 화면의 안내를 함께 고치고, 시행일을 새로 적어요.'],
  },
  {
    title: '8. 문의처',
    body: ['개인정보에 관한 문의는 운영진에게 카카오톡으로 연락해 주세요.'],
  },
]

const SUMMARY = [
  ['수집 항목', '이름, 파트, 카카오톡 ID'],
  ['목적', '출석 관리, 단톡방 초대'],
  ['전화번호 (선택)', '비상 연락'],
  ['보관 기간', '탈단 후 1년'],
  ['제3자 제공', '하지 않아요'],
] as const

/** 개인정보 처리방침 (AUTH-04). 로그인 없이 볼 수 있다. */
export function PrivacyPage() {
  const navigate = useNavigate()
  // 새 탭으로 열렸거나 직접 들어왔으면 돌아갈 기록이 없으므로 홈으로 보낸다.
  const back = () => (window.history.length > 1 ? navigate(-1) : navigate('/'))

  return (
    <div className="mx-auto min-h-dvh max-w-120 pb-10 md:max-w-2xl">
      <header className="px-5 pt-4 pb-6">
        <Link
          to="/"
          className="text-caption font-semibold tracking-widest text-muted-foreground"
        >
          GENTLE BROTHERS
        </Link>
        <h1 className="mt-4 text-title">개인정보 처리방침</h1>
        <p className="mt-2 text-label font-normal text-muted-foreground">
          시행일 {EFFECTIVE_DATE}
        </p>
      </header>

      <section aria-label="한눈에 보기" className="mx-5 mb-8 border border-border p-4">
        <h2 className="pb-2 text-caption font-semibold text-muted-foreground">한눈에 보기</h2>
        <dl className="grid grid-cols-[8rem_1fr] gap-y-2 text-label">
          {SUMMARY.map(([term, value]) => (
            <div key={term} className="contents">
              <dt className="font-normal text-muted-foreground">{term}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="flex flex-col gap-7 px-5">
        {SECTIONS.map((section) => (
          <section key={section.title}>
            <h2 className="text-heading">{section.title}</h2>
            <div className="mt-2 flex flex-col gap-2 text-label font-normal">
              {section.body.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </section>
        ))}
        <Button variant="outline" size="lg" className="md:self-start" onClick={back}>
          돌아가기
        </Button>
      </div>
    </div>
  )
}
