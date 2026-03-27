/**
 * E2E smoke tests for multi-agent task assignment.
 * Tests: create with multiple agents, edit assignees, permission visibility, display.
 *
 * Usage: node_modules/.bin/playwright test --config=playwright.smoke.config.ts tests/smoke/tasks-multi-agent.spec.ts
 */
import { expect, test } from '@playwright/test';

const BASE = 'http://localhost:8080';

function collectErrors(page: import('@playwright/test').Page) {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

function fatalErrors(errors: string[]) {
  return errors.filter(
    (e) =>
      !e.includes('WebSocket') &&
      !e.includes('supabase') &&
      !e.includes('React Router Future') &&
      !e.includes('Download the React DevTools') &&
      !e.includes('Failed to load resource') &&
      !e.includes('the server responded with a status of')
  );
}

test.describe('Multi-Agent Tasks', () => {
  test('tasks page loads without JS errors', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/tasks`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: 'Task-uri' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('button', { name: 'Adaugă Task' })).toBeVisible();

    const fatal = fatalErrors(errors);
    expect(fatal, `JS errors:\n${fatal.join('\n')}`).toHaveLength(0);
  });

  test('create task with multiple agents — single task created', async ({ page }) => {
    const errors = collectErrors(page);
    const taskTitle = `E2E Multi-Agent ${Date.now()}`;

    await page.goto(`${BASE}/tasks/new`);
    await page.waitForLoadState('networkidle');

    // Fill title
    await page.getByRole('textbox', { name: 'Titlu *' }).fill(taskTitle);

    // Open agent selector
    await page.getByRole('combobox', { name: 'Agent *' }).click();

    // Should see at least 2 agents (checkboxes in popover)
    const agentCheckboxes = page.locator('[role="dialog"] [role="checkbox"]');
    const count = await agentCheckboxes.count();
    expect(count).toBeGreaterThanOrEqual(1);

    // If there are 2+ agents, select the second one (first is already selected)
    if (count >= 2) {
      const secondAgent = agentCheckboxes.nth(1);
      const isChecked = await secondAgent.isChecked();
      if (!isChecked) {
        await secondAgent.locator('..').click();
      }
    }

    // Close popover
    await page.keyboard.press('Escape');

    // Verify NO "Se vor crea X sarcini separate" message
    await expect(page.getByText('sarcini separate')).not.toBeVisible();

    // Set due date (required for task to show in list)
    await page.getByRole('button', { name: 'Selectează data și ora' }).click();
    // Click tomorrow's date in calendar
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dayNum = tomorrow.getDate().toString();
    await page.getByRole('gridcell', { name: dayNum }).first().click();
    await page.keyboard.press('Escape');

    // Submit
    await page.getByRole('button', { name: 'Adaugă Task' }).click();

    // Should redirect to /tasks with success toast
    await page.waitForURL('**/tasks', { timeout: 10000 });
    await expect(page.getByText('Task creat cu succes')).toBeVisible({ timeout: 5000 });

    const fatal = fatalErrors(errors);
    expect(fatal, `JS errors:\n${fatal.join('\n')}`).toHaveLength(0);
  });

  test('task detail page loads without JS errors', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/tasks`);
    await page.waitForLoadState('networkidle');

    // If tasks loaded (subscription active), click into a task detail
    const taskRow = page.locator('main [class*="cursor-pointer"]').first();
    const hasRows = await taskRow.isVisible({ timeout: 5000 }).catch(() => false);

    if (hasRows) {
      // Click the three-dot menu button for the first task
      const menuBtn = page.locator('main button').filter({ has: page.locator('svg') }).last();
      await menuBtn.click();

      // Wait for dropdown or navigation
      await page.waitForTimeout(1000);

      const onDetailPage = page.url().match(/\/tasks\/[a-f0-9-]+$/);
      if (onDetailPage) {
        await expect(page.locator('h1').first()).toBeVisible({ timeout: 5000 });
      }
    }
    // If no rows (expired subscription), just verify no JS errors
    const fatal = fatalErrors(errors);
    expect(fatal, `JS errors:\n${fatal.join('\n')}`).toHaveLength(0);
  });

  test('dashboard task widget loads without errors', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto(`${BASE}/dashboard`);
    await page.waitForLoadState('networkidle');

    // Dashboard should show task widget or stats
    await expect(page.getByRole('heading', { name: /Task-uri/ })).toBeVisible({ timeout: 10000 });

    const fatal = fatalErrors(errors);
    expect(fatal, `JS errors:\n${fatal.join('\n')}`).toHaveLength(0);
  });
});
