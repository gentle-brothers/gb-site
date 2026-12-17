import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { registerSW } from 'virtual:pwa-register'
import { Providers } from '@/app/providers'
import { router } from '@/app/router'
import './index.css'

// 홈 화면에 추가하고 알림을 받으려면 service worker가 있어야 한다.
// 설치한 앱은 다시 열어도 페이지를 새로 읽지 않는다. 화면으로 돌아올 때 새 버전을 확인하고,
// 있으면 autoUpdate가 새로고침한다.
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') registration?.update().catch(() => {})
    })
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  </StrictMode>,
)
