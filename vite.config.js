// vite.config.js
import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss()
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const moduleId = id.replaceAll('\\', '/')
          if (!moduleId.includes('/node_modules/')) return undefined

          if (
            moduleId.includes('/node_modules/react/') ||
            moduleId.includes('/node_modules/react-dom/') ||
            moduleId.includes('/node_modules/scheduler/')
          ) {
            return 'react-vendor'
          }

          if (
            moduleId.includes('/node_modules/firebase/firestore') ||
            moduleId.includes('/node_modules/@firebase/firestore')
          ) {
            return 'firebase-firestore'
          }

          if (
            moduleId.includes('/node_modules/firebase/auth') ||
            moduleId.includes('/node_modules/@firebase/auth')
          ) {
            return 'firebase-auth'
          }

          if (
            moduleId.includes('/node_modules/firebase/app-check') ||
            moduleId.includes('/node_modules/@firebase/app-check')
          ) {
            return 'firebase-app-check'
          }

          if (
            moduleId.includes('/node_modules/firebase/') ||
            moduleId.includes('/node_modules/@firebase/')
          ) {
            return 'firebase-core'
          }

          if (
            moduleId.includes('/node_modules/framer-motion/') ||
            moduleId.includes('/node_modules/motion-dom/') ||
            moduleId.includes('/node_modules/motion-utils/') ||
            moduleId.includes('/node_modules/lucide-react/') ||
            moduleId.includes('/node_modules/@radix-ui/') ||
            moduleId.includes('/node_modules/class-variance-authority/') ||
            moduleId.includes('/node_modules/clsx/') ||
            moduleId.includes('/node_modules/tailwind-merge/')
          ) {
            return 'ui-vendor'
          }

          return undefined
        },
      },
    },
  },
})
