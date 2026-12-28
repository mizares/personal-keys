// Las hojas van antes que los componentes: su CSS debe poder ganar a mizares.css.
import './ui/styles/mizares.css';
import './ui/styles/fonts.css';
import './ui/styles/base.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { session } from './state/session';
import { installTriggers } from './state/triggers';
import { App } from './ui/App';
import { installTheme } from './ui/theme';

// Fuera de React: StrictMode no debe ejecutarlos dos veces.
installTheme(window, document.documentElement);
installTriggers(session, window, document);
void session.start();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
