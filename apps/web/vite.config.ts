import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'apple-touch-icon.png'],
      manifest: {
        name: '젠틀브라더스',
        short_name: '젠틀브라더스',
        lang: 'ko',
        start_url: '/',
        display: 'standalone',
        theme_color: '#14284B',
        background_color: '#14284B',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        importScripts: ['push-sw.js'],
        // 로그인 콜백처럼 /api로 이동하는 요청에 앱 화면을 돌려주면 안 된다.
        navigateFallbackDenylist: [/^\/api\//],
      },
      // 개발 서버에서도 알림을 확인할 수 있게 한다.
      devOptions: { enabled: true },
    }),
  ],
  server: {
    // 로그인 쿠키가 web과 같은 출처에 붙도록 api를 프록시한다. (카카오 Redirect URI도 5173 기준)
    proxy: { '/api': 'http://localhost:3000' },
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
})
