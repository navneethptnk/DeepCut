import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api/imdb': {
        target: 'https://v3.sg.media-imdb.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/imdb/, ''),
      },
      '/api/steam': {
        target: 'https://store.steampowered.com/api',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/steam/, ''),
      },
    },
  },
})
