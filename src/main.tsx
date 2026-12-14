import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { EvaShell } from '@/components/evangelion/shell'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './ErrorBoundary.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <EvaShell theme="original">
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </EvaShell>
  </StrictMode>,
)
