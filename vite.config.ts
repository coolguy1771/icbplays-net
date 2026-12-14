import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  plugins: [react(), cloudflare()],
  resolve: {
    alias: { '@': r('./src') },
  },
  build: {
    // Never inline assets as data: URIs, so the CSP can stay at 'self'.
    assetsInlineLimit: 0,
    sourcemap: false,
    rollupOptions: {
      // 404.html is served by Cloudflare for unknown paths (notFoundHandling: "404-page").
      input: { main: r('./index.html'), notFound: r('./404.html') },
    },
  },
})
