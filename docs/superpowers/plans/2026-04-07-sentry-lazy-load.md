# Sentry Lazy Load — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move Sentry SDK from synchronous bundle (~267KB minified) to async CDN loader (~2KB), reducing vendor-core from 496KB to ~229KB.

**Architecture:** Replace `@sentry/react` npm import with Sentry EU Loader Script (`js-de.sentry-cdn.com`). Config via `window.sentryOnLoad` + dashboard. Custom `AppErrorBoundary` replaces `Sentry.ErrorBoundary`.

**Tech Stack:** Sentry Loader Script (CDN), Vite, React 18, TypeScript

**Spec:** `docs/superpowers/specs/2026-04-07-sentry-lazy-load-design.md`

---

## Task 1: Add Sentry Loader Script to index.html

**Files:**
- Modify: `index.html`

- [ ] **Step 1: Add `window.sentryOnLoad` + loader script in `<head>`**

Add these two script blocks BEFORE the closing `</head>` tag, AFTER the twitter:card meta tag (line 27):

```html
    <!-- Sentry: config override (MUST be before loader script) -->
    <script>
      window.sentryOnLoad = function () {
        Sentry.init({
          environment: window.location.hostname === 'localhost' ? 'development' : 'production',
          sendDefaultPii: true,
          tracePropagationTargets: ['localhost', /^https:\/\/rlimecnytanppzmgbtlp\.supabase\.co/],
        });
      };
    </script>

    <!-- Sentry: EU CDN loader (js-de for EU orgs) -->
    <script
      src="https://js-de.sentry-cdn.com/6040585844767337881a3669b9856bb3.min.js"
      crossorigin="anonymous"
    ></script>
```

- [ ] **Step 2: Verify loader script returns real SDK (not no-op)**

```bash
curl -s "https://js-de.sentry-cdn.com/6040585844767337881a3669b9856bb3.min.js" | head -1 | cut -c1-80
```

Expected: minified JS starting with `!function(n,e,r,t,o,i,a,c,s){` (NOT `function _sentry_noopWarning`).

- [ ] **Step 3: Commit**

```bash
git add index.html
git commit -m "feat: add Sentry EU CDN loader script to index.html"
```

---

## Task 2: Create global Sentry type declaration

**Files:**
- Create: `src/types/sentry.d.ts`

- [ ] **Step 1: Create type declaration file**

Create `src/types/sentry.d.ts`:

```typescript
interface Window {
  Sentry?: {
    captureException: (error: Error, context?: Record<string, unknown>) => void;
  };
  sentryOnLoad?: () => void;
}
```

- [ ] **Step 2: Verify TypeScript picks it up**

```bash
npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
git add src/types/sentry.d.ts
git commit -m "feat: add global Window.Sentry type declaration"
```

---

## Task 3: Create AppErrorBoundary component

**Files:**
- Create: `src/components/AppErrorBoundary.tsx`

- [ ] **Step 1: Create the ErrorBoundary**

Create `src/components/AppErrorBoundary.tsx`:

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

- [ ] **Step 2: Verify TypeScript**

```bash
npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/AppErrorBoundary.tsx
git commit -m "feat: add custom AppErrorBoundary with Sentry fallback"
```

---

## Task 4: Rewire main.tsx and delete instrument.ts

**Files:**
- Modify: `src/main.tsx`
- Delete: `src/instrument.ts`

- [ ] **Step 1: Rewrite main.tsx**

Replace entire content of `src/main.tsx` with:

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

- [ ] **Step 2: Delete instrument.ts**

```bash
git rm src/instrument.ts
```

- [ ] **Step 3: Verify no other files import from deleted files**

```bash
grep -r "instrument" src/ --include="*.ts" --include="*.tsx" | grep -v node_modules
grep -r "@sentry/react" src/ --include="*.ts" --include="*.tsx" | grep -v node_modules
```

Expected: zero results for both.

- [ ] **Step 4: Run TypeScript check**

```bash
npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 5: Commit**

```bash
git add src/main.tsx
git commit -m "refactor: remove synchronous Sentry import, use AppErrorBoundary"
```

---

## Task 5: Remove @sentry/react and verify build

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Uninstall @sentry/react**

```bash
npm uninstall @sentry/react
```

- [ ] **Step 2: Verify no remaining imports**

```bash
grep -r "@sentry/react" src/ --include="*.ts" --include="*.tsx"
```

Expected: zero results.

- [ ] **Step 3: Run TypeScript check**

```bash
npx tsc --noEmit
```

Expected: zero errors. If errors appear, fix remaining imports.

- [ ] **Step 4: Run production build and verify bundle size**

```bash
npm run build 2>&1 | grep "vendor-core"
```

Expected: `vendor-core` should be ~229KB (down from ~496KB). If Sentry is still in the bundle, something was missed.

- [ ] **Step 5: Verify Sentry is NOT in any chunk**

```bash
grep -l "captureException\|browserTracing\|replayIntegration" dist/assets/*.js
```

Expected: zero results (Sentry code should no longer be bundled).

- [ ] **Step 6: Run vitest**

```bash
npx vitest run
```

Note: Some tests may fail if they imported from `@sentry/react` — fix any test imports.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json
git commit -m "refactor: remove @sentry/react — SDK now loaded via CDN loader"
```

---

## Task 6: Verify end-to-end in browser

**Files:** None (manual verification)

- [ ] **Step 1: Start dev server and open app**

```bash
npm run dev
```

Open `http://localhost:8080` in browser.

- [ ] **Step 2: Check console for Sentry loader**

Open DevTools → Console. Should NOT see "The Sentry loader you are trying to use isn't working anymore". Should see Sentry SDK loaded in Network tab (request to `js-de.sentry-cdn.com` or `browser.sentry-cdn.com`).

- [ ] **Step 3: Verify error tracking works**

Open DevTools Console and run:

```javascript
Sentry.captureMessage('Test from lazy-loaded Sentry');
```

Check Sentry dashboard — message should appear within 30 seconds.

- [ ] **Step 4: Verify ErrorBoundary works**

Temporarily add a throw in any component to trigger the boundary. Verify:
- Fallback UI renders ("A apărut o eroare neașteptată" + reload button)
- Error appears in Sentry dashboard

- [ ] **Step 5: Verify source maps show original TypeScript**

After Step 4 error appears in Sentry dashboard, click on it. Verify stack trace shows original `.tsx`/`.ts` filenames and line numbers (not `index-xxxxx.js:12345` minified). If minified → release tag mismatch between `@sentry/vite-plugin` and dashboard config.

- [ ] **Step 6: Configure Sentry dashboard Releases**

Sentry dashboard → Settings → Releases:
- Enable GitHub integration (auto-creates releases from commits)
- Or manually set release name to match `VITE_SENTRY_RELEASE` from build

- [ ] **Step 7: Test with ad blocker (Sentry CDN blocked)**

Enable uBlock Origin or similar. Reload page. Verify:
- App loads normally (no JS errors in console)
- ErrorBoundary still works (Sentry just silently off)
- Console shows `[ErrorBoundary] Sentry not available:` if error triggered

- [ ] **Step 8: Commit (if any fixes were needed)**

---

## Summary

| Task | What it delivers | Files |
|------|-----------------|-------|
| 1 | Loader script in HTML | `index.html` |
| 2 | TypeScript types for window.Sentry | `src/types/sentry.d.ts` |
| 3 | Custom ErrorBoundary | `src/components/AppErrorBoundary.tsx` |
| 4 | Rewire main.tsx, delete instrument.ts | `src/main.tsx`, `src/instrument.ts` |
| 5 | Remove npm package, verify bundle | `package.json` |
| 6 | End-to-end verification | Manual |

**Total: 6 tasks.** Each task is independent and commitable. Tasks 1-3 can be done in any order. Task 4 depends on Task 3. Task 5 depends on Task 4. Task 6 is final verification.

**Post-deploy:** Configure Sentry dashboard (Project Settings → Client Keys → Loader Script) with EU CDN, auto-init enabled, sample rates as per spec.
