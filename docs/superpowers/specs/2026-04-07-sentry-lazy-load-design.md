# Sentry Lazy Load via Loader Script — Design Spec

**Date**: 2026-04-07
**Status**: Reviewed (6 reviewers + manual verification)
**Author**: Claude + User

## Problem

Sentry SDK (`@sentry/react`) adaugă ~267KB minified (~88KB gzip) în `vendor-core` chunk, încărcat sincron la fiecare page load. Include Browser Tracing + Session Replay care nu sunt necesare acum (pre-launch).

## Solution

Înlocuim importul sincron cu **Sentry Loader Script** — un snippet de ~2KB din CDN-ul Sentry care:
1. Bufferează erorile imediat (zero pierderi)
2. Încarcă SDK-ul complet async după ce pagina e interactivă
3. Permite configurare din Sentry dashboard fără redeploy (sample rates, integrations)

## Architecture

### Flow

```
Browser load:
  1. window.sentryOnLoad defined (inline script, <head>)
  2. Loader script loads from js-de.sentry-cdn.com (EU CDN, sync, ~2KB)
  3. Loader creates proxy Sentry object, buffers calls
  4. React app renders (fără @sentry/react în bundle)
  5. Custom ErrorBoundary catches crashes, calls window.Sentry?.captureException()
  6. Loader fetches full SDK async (~100-200KB, post-TTI)
  7. Loader calls window.sentryOnLoad → Sentry.init() with our config
  8. SDK processes buffered error queue
  9. Full Sentry operational
```

### Bundle Impact (measured)

| Metric | Before | After |
|--------|--------|-------|
| `vendor-core.js` | 496 KB (gzip 162KB) | ~229 KB (gzip 74KB) |
| Sentry in bundle | 267KB minified, 88KB gzip | 0 (loaded async from CDN) |
| FCP impact | Blocks rendering | Zero — async load post-TTI |

## Changes

### 1. `index.html` — Add Loader Script in `<head>`

**IMPORTANT**: `window.sentryOnLoad` MUST be defined BEFORE the loader script tag. This is the official Sentry pattern for overriding init config.

```html
<head>
  <!-- ... existing meta tags ... -->

  <!-- Sentry: define config override BEFORE loader script -->
  <script>
    window.sentryOnLoad = function () {
      Sentry.init({
        environment: window.location.hostname === 'localhost' ? 'development' : 'production',
        sendDefaultPii: true,
        tracePropagationTargets: ['localhost', /^https:\/\/rlimecnytanppzmgbtlp\.supabase\.co/],
      });
    };
  </script>

  <!-- Sentry: EU CDN loader (js-de for EU orgs, NOT js.sentry-cdn.com) -->
  <script
    src="https://js-de.sentry-cdn.com/6040585844767337881a3669b9856bb3.min.js"
    crossorigin="anonymous"
  ></script>
</head>
```

**Key decisions:**

- **EU CDN domain**: `js-de.sentry-cdn.com` (NOT `js.sentry-cdn.com` which returns a no-op for EU orgs — confirmed bug getsentry/sentry-docs#12788)
- **Auto-init ENABLED in dashboard**: The loader auto-calls `Sentry.init()` with DSN from dashboard config. Our `sentryOnLoad` callback runs first to add extra options (`sendDefaultPii`, `tracePropagationTargets`). We do NOT call `Sentry.init()` again — it merges with auto-init.
- **Sample rates controlled from dashboard**: `tracesSampleRate`, `replaysSessionSampleRate`, `replaysOnErrorSampleRate` are all set in Sentry dashboard (Project Settings → Client Keys → Loader Script config). Zero redeploy to change them.
- **Release tag**: Set in Sentry dashboard per-release. The `@sentry/vite-plugin` uploads source maps with the same release tag. No meta tag injection needed — dashboard controls this.
- **If CDN is blocked** (ad blockers): `window.sentryOnLoad` is just a variable assignment — no crash. Error tracking silently disabled. Acceptable for internal CRM with managed browsers.

### 2. `src/instrument.ts` — Delete

No longer needed. Configuration is split between:
- Dashboard: DSN, release, sample rates, integrations toggle
- `index.html` inline: `sendDefaultPii`, `tracePropagationTargets`

### 3. `src/main.tsx` — Replace Sentry.ErrorBoundary

Before:
```tsx
import './instrument';
import * as Sentry from '@sentry/react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <Sentry.ErrorBoundary fallback={<p>A apărut o eroare neașteptată. Reîncarcă pagina.</p>}>
    <App />
  </Sentry.ErrorBoundary>
);
```

After:
```tsx
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
```

### 4. `src/components/AppErrorBoundary.tsx` — New File

Custom React ErrorBoundary that works with or without Sentry loaded:

```tsx
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class AppErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Report to Sentry if loaded (loader buffers if SDK still loading)
    if (window.Sentry?.captureException) {
      window.Sentry.captureException(error, {
        contexts: { react: { componentStack: errorInfo.componentStack } },
      });
    } else {
      console.error('[ErrorBoundary] Sentry not available:', error, errorInfo);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '2rem', textAlign: 'center', fontFamily: 'system-ui' }}>
          <h1 style={{ fontSize: '1.25rem', marginBottom: '0.5rem' }}>A apărut o eroare neașteptată</h1>
          <p style={{ color: '#666' }}>Reîncarcă pagina sau contactează suportul.</p>
          <button
            onClick={() => window.location.reload()}
            style={{ marginTop: '1rem', padding: '0.5rem 1rem', cursor: 'pointer' }}
          >
            Reîncarcă
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
```

### 5. `src/types/sentry.d.ts` — New File

Global type declaration for `window.Sentry` (avoids inline casts):

```typescript
interface Window {
  Sentry?: {
    captureException: (error: Error, context?: Record<string, unknown>) => void;
  };
  sentryOnLoad?: () => void;
}
```

### 6. `vite.config.ts` — No Runtime Changes

`sentryVitePlugin` stays unchanged (source map uploads at build time). No `transformIndexHtml` needed — release is managed in Sentry dashboard, not injected into HTML.

### 7. `package.json` — Remove `@sentry/react`

```bash
npm uninstall @sentry/react
```

`@sentry/vite-plugin` stays as devDependency (build-time only).

### 8. Sentry Dashboard Configuration

After deploy, configure in Sentry dashboard:

**Project Settings → Client Keys → Loader Script:**

| Setting | Value Now | Value at Scale (100+ clients) |
|---------|-----------|-------------------------------|
| Initialize SDK | Enabled (auto-init) | Enabled |
| Error tracking | 100% | 100% |
| Tracing sample rate | 0% | 5-10% |
| Replay on error | 100% | 100% |
| Replay session | 0% | 10% |

**Project Settings → Releases:**
- Set release name per deploy (matches `@sentry/vite-plugin` release tag)
- Or use Sentry GitHub integration for auto-release from commits

All changeable at any time without redeploy.

## What Stays the Same

- Sentry DSN (same project, same org)
- Source map uploads at build time (`@sentry/vite-plugin`)
- Error deduplication and alerting rules
- EU data region (`ingest.de.sentry.io`)

## What Changes

- `@sentry/react` removed from client bundle (~267KB minified / ~88KB gzip saved from `vendor-core`)
- SDK loads async from EU Sentry CDN (`js-de.sentry-cdn.com`)
- Sample rates configurable from dashboard (no redeploy needed)
- Custom ErrorBoundary with reload button (better UX)
- `window.sentryOnLoad` pattern replaces synchronous `Sentry.init()`

## Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| CDN blocked (ad blockers) | `sentryOnLoad` is a plain variable — no crash. Acceptable for internal CRM with managed browsers. Console fallback in ErrorBoundary. |
| Errors before SDK loads | Loader bufferează automat — zero pierderi |
| Source maps mismatch | `@sentry/vite-plugin` + dashboard release must match. Verify after first deploy. |
| CSP blocks CDN script | Add `js-de.sentry-cdn.com` to CSP `script-src` if CSP is configured |
| SRI not possible | Loader script URL is dynamic (no static hash). Accepted — CRM intern, no public-facing. |

## Testing

1. Build locally → verify `vendor-core.js` is ~229KB (down from ~496KB)
2. Open app → verify no console errors
3. Throw a test error → verify it appears in Sentry dashboard with correct release
4. Check Network tab → verify Sentry SDK loads async (not in main bundle)
5. Check source maps → trigger error, verify stack trace shows original TypeScript (not minified)
6. Test with ad blocker enabled → verify app still works (error tracking silently off)

## File Summary

| File | Action |
|------|--------|
| `index.html` | Add `sentryOnLoad` + EU loader script in `<head>` |
| `src/instrument.ts` | Delete |
| `src/main.tsx` | Remove Sentry imports, use AppErrorBoundary |
| `src/components/AppErrorBoundary.tsx` | New — custom error boundary |
| `src/types/sentry.d.ts` | New — global `Window.Sentry` type declaration |
| `vite.config.ts` | No changes (plugin stays) |
| `package.json` | Remove `@sentry/react` |
| Sentry Dashboard | Configure loader: EU CDN, auto-init, sample rates, release |

## Accepted Trade-offs

- **Ad blockers** may block `js-de.sentry-cdn.com` — acceptable for internal CRM with managed browsers
- **SRI** not possible on loader script (dynamic URL) — acceptable for internal CRM
- **Release management** requires dashboard config per deploy — mitigated by Sentry GitHub integration for auto-releases

## Review History

Reviewed by 6 reviewers (Gemini, DeepSeek, Codex, Qwen, Perplexity + spec subagent) on 2026-04-07.
Key corrections from review:
- EU CDN domain: `js-de.sentry-cdn.com` (not `js.sentry-cdn.com` — no-op bug for EU orgs)
- `window.sentryOnLoad` pattern (not `Sentry.onLoad` — different API)
- Auto-init enabled + dashboard control (not manual init — enables sample rate changes without redeploy)
- Bundle savings corrected: 267KB minified / 88KB gzip (measured, not estimated)
- ErrorBoundary uses `contexts.react.componentStack` (not `extra`)
- Console fallback when Sentry unavailable
