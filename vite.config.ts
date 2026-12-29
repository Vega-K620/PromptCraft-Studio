import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    entries: ['index.html'],
  },
  server: {
    watch: {
      ignored: ['**/dev_tool/**', '**/dist-electron/**', '**/.app-profile/**', '**/.app-profile-dev/**'],
    },
    fs: {
      deny: ['dev_tool'],
    },
  },
  test: {
    environment: 'node',
    testTimeout: 15000,
    include: ['tests/**/*.test.ts'],
    exclude: ['dev_tool/**', 'node_modules/**', 'dist/**', 'dist-electron/**'],
  },
})
