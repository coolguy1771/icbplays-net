import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { EvaShell } from '@/components/evangelion/shell'
import { ErrorScreen } from './ErrorScreen'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <EvaShell theme="original">
      <ErrorScreen
        code="ERROR 404 · SIGNAL LOST"
        title="PAGE NOT FOUND"
        jp="信号途絶"
        message="Nothing is at this address. The page may have moved, or the link is wrong."
      />
    </EvaShell>
  </StrictMode>,
)
