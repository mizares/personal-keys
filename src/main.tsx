import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { session } from './state/session';
import { installTriggers } from './state/triggers';
import { App } from './ui/App';

// Fuera de React: StrictMode no debe ejecutarlos dos veces.
installTriggers(session, window, document);
void session.start();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
