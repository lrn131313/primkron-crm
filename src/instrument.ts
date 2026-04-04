import * as Sentry from '@sentry/react';

Sentry.init({
  dsn: 'https://6040585844767337881a3669b9856bb3@o4511124329594880.ingest.de.sentry.io/4511124332609616',
  release: import.meta.env.VITE_SENTRY_RELEASE || undefined,
  environment: import.meta.env.MODE,
  sendDefaultPii: true,
  integrations: [Sentry.browserTracingIntegration(), Sentry.replayIntegration()],
  // Tracing — capture 100% of transactions
  tracesSampleRate: 1.0,
  // Distributed tracing targets
  tracePropagationTargets: ['localhost', /^https:\/\/rlimecnytanppzmgbtlp\.supabase\.co/],
  // Session Replay
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
});
