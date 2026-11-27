import { Component, type ReactNode } from 'react'
import { STORAGE_KEY } from '../state/store'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  message: string
}

/**
 * Error boundary: if any screen throws during render, the whole app
 * used to white-screen. Now the user sees a friendly fallback with
 * a way to reset saved data (the most common cause of a render
 * crash is corrupt localStorage) and reload.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: unknown): State {
    return { hasError: true, message: error instanceof Error ? error.message : String(error) }
  }

  componentDidCatch(error: unknown): void {
    console.error('Monthly Budget Planner crashed:', error)
  }

  private resetAndReload = () => {
    try {
      localStorage.removeItem(STORAGE_KEY)
      // Rates cache keys: v1 covered only 15 currencies, v2 the full
      // 154 — clear both so a reset never leaves a stale table behind.
      localStorage.removeItem('monthly-budget-planner-rates-v1')
      localStorage.removeItem('monthly-budget-planner-rates-v2')
    } catch {
      // storage unavailable — reload anyway
    }
    window.location.reload()
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <div className="app">
        <main>
          <div className="card">
            <h2 className="page-title">Something went wrong</h2>
            <p className="muted">
              The app hit an unexpected error and could not show this screen.
              Your data is stored on this device — resetting it will restore
              the demo month.
            </p>
            {this.state.message && <p className="muted">{this.state.message}</p>}
            <div className="row full">
              <button className="primary" onClick={() => window.location.reload()}>
                Try again
              </button>
              <button className="danger" onClick={this.resetAndReload}>
                Reset saved data and reload
              </button>
            </div>
          </div>
        </main>
      </div>
    )
  }
}
