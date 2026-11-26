import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { StoreProvider } from './state/store'
import { RatesProvider } from './state/rates'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <StoreProvider>
      <RatesProvider>
        <App />
      </RatesProvider>
    </StoreProvider>
  </React.StrictMode>,
)
