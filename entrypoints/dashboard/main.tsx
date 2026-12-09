import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { sendToBackground } from '@/messaging/bus';
import '@/ui/styles/tailwind.css';
import { App } from './App';

const root = document.getElementById('root');
if (root) {
  void sendToBackground({ type: 'RECONCILE_STALE_SESSIONS', payload: {} }).then(() => {
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
}
