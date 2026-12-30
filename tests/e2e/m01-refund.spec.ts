import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'docs', 'screenshots', 'm01');

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

test('full M01 refund flow: ready -> $100 failure -> stale warning -> $50 pass -> timeout off -> reset', async ({
  page,
}, testInfo) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const externalRequests: string[] = [];
  const failedRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1:') && !url.startsWith('data:')) {
      externalRequests.push(url);
    }
  });
  page.on('requestfailed', (req) => {
    failedRequests.push(`${req.url()} (${req.failure()?.errorText ?? 'unknown'})`);
  });

  const projectName = testInfo.project.name;

  await page.goto('/');

  // Honest ready state before running
  await expect(page.getByRole('heading', { name: 'TraceLab' })).toBeVisible();
  await expect(page.getByText('Simulated', { exact: true })).toBeVisible();
  await expect(page.getByText('Ready to run')).toBeVisible();
  await expect(page.getByLabel('Blind retry')).toBeChecked();
  await expect(page.getByLabel(/Lose first response after commit/)).toBeChecked();
  await expect(page.getByRole('button', { name: 'Run scenario' })).toBeVisible();

  // Strict helper: verifies neither document nor any section clips past the viewport edge
  const assertNoOverflow = async (label: string) => {
    const report = await page.evaluate(() => {
      const vw = window.innerWidth;
      const issues: string[] = [];
      if (document.documentElement.scrollWidth > vw + 1) {
        issues.push(`document.scrollWidth=${document.documentElement.scrollWidth} > vw=${vw}`);
      }
      for (const el of document.querySelectorAll('main, section, .panel, .event-row-btn')) {
        const rect = el.getBoundingClientRect();
        if (rect.right > vw + 1) {
          issues.push(`${el.tagName}.${el.className} right=${Math.round(rect.right)} > vw=${vw}`);
        }
      }
      return issues;
    });
    expect(report, `Overflow detected in ${label}`).toEqual([]);
  };

  // Assert no horizontal overflow on ready state
  await assertNoOverflow('ready');

  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, `${projectName}-01-ready.png`),
    fullPage: true,
  });

  // 1) Run Blind retry with post-commit timeout -> $100 double refund
  await page.getByRole('button', { name: 'Run scenario' }).click();

  await expect(page.getByTestId('amount-comparison')).toHaveText('$100 refunded · $50 requested');
  await expect(page.getByTestId('request-summary')).toHaveText('2 requests · 2 refunds');
  await expect(page.getByText('Failed — double refund persisted')).toBeVisible();
  await expect(page.getByText('Duplicate effect').first()).toBeVisible();

  // Inspect raw JSON disclosure
  const rawJsonSummary = page.getByText('Raw event JSON');
  await rawJsonSummary.click();
  await expect(page.locator('.json-pre')).toContainText('service.refund_committed');

  // Verify no horizontal overflow on failure state
  await assertNoOverflow('failure');

  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, `${projectName}-02-failure.png`),
    fullPage: true,
  });

  // 2) Change retry policy -> stale banner must appear so old run isn't confused with new config
  await page.getByText('Retry with same key').click();
  await expect(page.getByText(/Settings changed\./)).toBeVisible();
  await expect(page.getByText('Previous settings')).toBeVisible();

  // 3) Run with stable key -> $50 pass, 2 requests · 1 refund
  await page.getByRole('button', { name: 'Run scenario' }).click();

  await expect(page.getByTestId('amount-comparison')).toHaveText('$50 refunded · $50 requested');
  await expect(page.getByTestId('request-summary')).toHaveText('2 requests · 1 refund');
  await expect(page.getByText('Passed — single refund verified')).toBeVisible();
  await expect(page.getByText('Duplicate prevented').first()).toBeVisible();
  await expect(page.getByText(/Settings changed\./)).toHaveCount(0);

  await assertNoOverflow('pass');

  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, `${projectName}-03-pass.png`),
    fullPage: true,
  });

  // 4) Keyboard check on event selection
  const firstEventBtn = page.locator('.event-row-btn').first();
  await firstEventBtn.focus();
  await page.keyboard.press('Enter');
  await expect(firstEventBtn).toHaveAttribute('aria-pressed', 'true');

  // 5) Timeout off -> 1 request · 1 refund
  await page.getByLabel(/Lose first response after commit/).uncheck();
  await expect(page.getByText(/Settings changed\./)).toBeVisible();
  await page.getByRole('button', { name: 'Run scenario' }).click();
  await expect(page.getByTestId('request-summary')).toHaveText('1 request · 1 refund');
  await expect(page.getByTestId('amount-comparison')).toHaveText('$50 refunded · $50 requested');

  // 6) Reset returns cleanly to default ready state
  await page.locator('.action-buttons').getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByText('Ready to run')).toBeVisible();
  await expect(page.getByLabel('Blind retry')).toBeChecked();
  await expect(page.getByLabel(/Lose first response after commit/)).toBeChecked();
  await expect(page.getByText('0 refund entries written yet.')).toBeVisible();

  // Standing zero-error & local-only checks
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
  expect(failedRequests).toEqual([]);
});
