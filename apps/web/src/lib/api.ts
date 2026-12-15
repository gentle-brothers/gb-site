const BASE = '/api/v1'

/** 서버의 오류 응답 `{ code, message }`를 담는다. 화면은 status와 code로 분기한다. */
export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  constructor(status: number, code?: string, message?: string) {
    super(message ?? `API ${status}`)
    this.status = status
    this.code = code
  }
}

let refreshing: Promise<boolean> | null = null

/** 동시에 여러 요청이 401을 받아도 리프레시는 한 번만 보낸다. (토큰 회전 때문에 중요) */
function refreshOnce() {
  refreshing ??= fetch(`${BASE}/auth/refresh`, {
    method: 'POST',
    credentials: 'same-origin',
  })
    .then((res) => res.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

/** 토큰은 httpOnly 쿠키라 JS에서 다루지 않는다. 401이면 리프레시를 한 번 시도하고 재시도한다. */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const send = () =>
    fetch(`${BASE}${path}`, { ...init, credentials: 'same-origin' })

  let res = await send()
  if (res.status === 401 && path !== '/auth/refresh' && (await refreshOnce())) {
    res = await send()
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      code?: unknown
      message?: unknown
    } | null
    throw new ApiError(
      res.status,
      typeof body?.code === 'string' ? body.code : undefined,
      typeof body?.message === 'string' ? body.message : undefined,
    )
  }
  return (res.status === 204 ? undefined : await res.json()) as T
}
