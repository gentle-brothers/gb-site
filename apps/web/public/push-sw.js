// 푸시 수신과 알림 클릭. vite-plugin-pwa가 만드는 service worker가 importScripts로 읽는다.
self.addEventListener('push', (event) => {
  const message = event.data?.json() ?? {}
  event.waitUntil(
    self.registration.showNotification(message.title ?? '젠틀브라더스', {
      body: message.body,
      tag: message.tag,
      icon: '/pwa-192.png',
      data: { url: message.url, chatUrl: message.chatUrl },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  // 채팅방 안내는 카카오톡 오픈채팅방, 팀채팅 주소만 앱 밖으로 연다. 그 밖의 주소는 열지 않는다.
  const { chatUrl } = event.notification.data ?? {}
  const chat = typeof chatUrl === 'string' && /^https:\/\/(open|invite)\.kakao\.com\//.test(chatUrl) ? chatUrl : null
  // 앱 안의 경로만 연다.
  const target = new URL(event.notification.data?.url ?? '/', self.location.origin)
  const url = target.origin === self.location.origin ? target.href : self.location.origin
  event.waitUntil(
    (async () => {
      if (chat) {
        // 링크를 눌렀다는 기록. 앱을 거치지 않으니 여기서 남기고, 실패해도 열기는 계속한다.
        const eventId = /^\/schedule\/([0-9a-f-]{36})$/.exec(target.pathname)?.[1]
        if (eventId) {
          await fetch(`/api/v1/events/${eventId}/after-party/chat-click`, { method: 'POST', credentials: 'same-origin' }).catch(() => undefined)
        }
        // 열 수 없는 기기에서는 예외가 나므로 앱의 일정 화면으로 간다.
        try {
          await self.clients.openWindow(chat)
          return
        } catch {
          // 아래에서 앱 화면을 연다.
        }
      }
      const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (!open) return self.clients.openWindow(url)
      await open.focus()
      return open.navigate(url).catch(() => self.clients.openWindow(url))
    })(),
  )
})
