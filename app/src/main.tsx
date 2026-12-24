import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing app root');

// Home-screen web version only: register the offline service worker.
// Skipped inside the native Capacitor shell (non-http origin).
if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  window.location.protocol.startsWith('http')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* Offline support is optional; the app works without it. */
    });
  });
}
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
