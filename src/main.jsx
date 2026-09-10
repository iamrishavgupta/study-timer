import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'framer-motion'
import '@fontsource-variable/manrope'
import '@fontsource-variable/plus-jakarta-sans'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './AuthContext.jsx'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { FeedbackProvider } from '@/components/feedback/FeedbackProvider'
import { PwaStatus } from '@/components/pwa/PwaStatus'
import { ThemeProvider } from '@/components/theme-provider'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <ThemeProvider defaultTheme="system">
        <MotionConfig reducedMotion="user">
          <FeedbackProvider>
            <AuthProvider>
              <App />
            </AuthProvider>
            <PwaStatus />
          </FeedbackProvider>
        </MotionConfig>
      </ThemeProvider>
    </ErrorBoundary>
  </StrictMode>,
)
