import './instrument'; // Sentry must be first import
import * as Sentry from '@sentry/react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <Sentry.ErrorBoundary fallback={<p>A apărut o eroare neașteptată. Reîncarcă pagina.</p>}>
    <App />
  </Sentry.ErrorBoundary>
);
