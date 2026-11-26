import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import { StoreProvider } from './state/store'
import { RatesProvider } from './state/rates'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <StoreProvider>
        <RatesProvider>
          <App />
        </RatesProvider>
      </StoreProvider>
    </ErrorBoundary>
  </React.StrictMode>,
)
