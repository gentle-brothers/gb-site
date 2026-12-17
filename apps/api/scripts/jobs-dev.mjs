// 로컬에는 Cloud Scheduler가 없어 대신 예약 알림 실행 엔드포인트를 부른다. 개발용이다.
const secret = process.env.INTERNAL_JOB_SECRET;
if (!secret) {
  console.error('apps/api/.env에 INTERNAL_JOB_SECRET을 넣어 주세요');
  process.exit(1);
}
const url = `http://localhost:${process.env.PORT ?? 3000}/api/v1/internal/jobs/run`;

async function run() {
  const time = new Date().toLocaleTimeString('ko-KR', { hourCycle: 'h23' });
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'X-Internal-Secret': secret } });
    if (!res.ok) return console.error(`${time} 실패 (status ${res.status})`);
    const { done, canceled, failed } = await res.json();
    if (done + canceled + failed > 0) console.log(`${time} 처리 ${done}, 취소 ${canceled}, 실패 ${failed}`);
  } catch {
    console.error(`${time} api 서버에 연결할 수 없어요`);
  }
}

console.log('예약 알림을 20초마다 처리해요. 끄려면 Ctrl+C');
await run();
setInterval(run, 20_000);
