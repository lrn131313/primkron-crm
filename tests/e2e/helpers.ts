import type { Page } from '@playwright/test';

export const BASE = 'http://localhost:8080';

/** Collect JS console errors during a test */
export function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

/** Filter out known noise (WebSocket, Supabase realtime, React DevTools) */
export function fatalErrors(errors: string[]) {
  return errors.filter(
    (e) =>
      !e.includes('WebSocket') &&
      !e.includes('supabase') &&
      !e.includes('React Router Future') &&
      !e.includes('Download the React DevTools')
  );
}

/** Fill a form field by its label */
export async function fillField(page: Page, label: string, value: string) {
  const field = page.getByLabel(label, { exact: false });
  await field.fill(value);
}

/** Expect a toast notification with given text */
export async function expectToast(page: Page, text: string) {
  await page.getByText(text).waitFor({ state: 'visible', timeout: 5000 });
}

/** Assert zero fatal JS errors accumulated */
export function assertNoFatalErrors(errors: string[]) {
  const fatal = fatalErrors(errors);
  if (fatal.length > 0) {
    throw new Error(`JS errors found:\n${fatal.join('\n')}`);
  }
}
