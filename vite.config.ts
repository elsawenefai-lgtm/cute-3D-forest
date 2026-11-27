import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  server: { port: 5173 },
  // three.js 本身就很大，單一 bundle 是預期的
  build: { chunkSizeWarningLimit: 1600 },
})
