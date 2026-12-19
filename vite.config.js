import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'],
      manifest: {
        name: 'Listas',
        short_name: 'Listas',
        description: 'Shopping, travel and notes lists shared with your family',
        theme_color: '#F4F4F5',
        background_color: '#FFFFFF',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        // Share → Listas: a link shared from Chrome, Instagram, a blog… opens Listas and is read as a recipe
        share_target: { action: '/', method: 'GET', params: { title: 'share_title', text: 'share_text', url: 'share_url' } },
        // icon-512/192 ("any") are what Chrome draws on its splash screen on Android. Their bars sit
        // 12 px (of 512) above centre on purpose: Chrome centres its splash icon below the status bar,
        // so the logo would otherwise drop when Chrome takes over from Android's launch animation.
        // The maskable icon (home screen) and the iPhone/tab icons stay centred.
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // Hebrew and Arabic fonts: not pre-downloaded for everyone; cached on first use (below)
        globIgnores: ['**/rubik-*.woff2', '**/noto-sans-arabic-*.woff2'],
        importScripts: ['push-sw.js'],
        navigateFallbackDenylist: [/^\/api\//, /\.html$/],
        runtimeCaching: [
          {
            // the Home cards' photos (Supabase Storage, another origin): kept for offline once seen
            urlPattern: /\/storage\/v1\/object\/public\/thumbs\//i,
            handler: 'CacheFirst',
            options: { cacheName: 'card-photos', cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 } }
          },
          {
            urlPattern: /\/assets\/(rubik|noto-sans-arabic)-.*\.woff2$/i,
            handler: 'CacheFirst',
            options: { cacheName: 'script-fonts', expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 } }
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'google-fonts-cache', expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 } }
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'google-fonts-files', expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 }, cacheableResponse: { statuses: [0, 200] } }
          }
        ]
      }
    })
  ]
})
