// Handwriting fonts for the dealer signature (typed mode) — loaded once at the
// app entry so they're available app-wide (editor NodeView + Settings preview)
// WITHOUT putting a CSS import in the editor-extension chain that the tsx seed
// script (scripts/seed-default-templates.ts) imports. See DealerSignatureView.
import '@fontsource/dancing-script';
import '@fontsource/caveat';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
