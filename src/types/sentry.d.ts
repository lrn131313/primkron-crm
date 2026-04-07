interface Window {
  Sentry?: {
    captureException: (error: Error, context?: Record<string, unknown>) => void;
  };
  sentryOnLoad?: () => void;
}
