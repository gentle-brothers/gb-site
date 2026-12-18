/** 010-1234-5678 형태로 보여 준다. 저장은 숫자만 한다. */
export const formatPhone = (digits: string) =>
  digits.replace(/^(02|0\d{2})(\d{3,4})(\d{4})$/, '$1-$2-$3')

export const formatKst = (iso: string) =>
  new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))
