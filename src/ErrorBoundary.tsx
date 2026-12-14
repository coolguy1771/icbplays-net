import { Component, type ErrorInfo, type ReactNode } from 'react'
import { ErrorScreen } from './ErrorScreen'

/**
 * Catches render errors anywhere in the board and shows the error plate
 * instead of a blank page. Details go to the console only, never the UI.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Render error', error, info.componentStack)
  }

  render() {
    if (this.state.failed) {
      return (
        <ErrorScreen
          code="ERROR · SYSTEM FAULT"
          title="SYSTEM FAULT"
          jp="系統異常"
          message="Something on this page stopped working. Reload to try again."
          action={{ label: 'RELOAD', onClick: () => window.location.reload() }}
        />
      )
    }
    return this.props.children
  }
}
