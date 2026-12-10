import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Builds a small, realistic story (an instructor, a class, a learner with finished attempts) and saves
 * each main page at desktop (1440 px) and phone (390 px) width. See screenshots.config.ts.
 */
const OUT = process.env.SHOTS_DIR ?? join(__dirname, '..', 'test-results', 'a3-screenshots');
mkdirSync(OUT, { recursive: true });

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const PASSWORD = 'correct-horse-battery';
const ADMIN = { email: 'admin@prodlike.local', password: 'change-me-please' };
const run = Date.now().toString(36);
const TEACHER = { name: 'Sara Malik', email: `sara.${run}@nust.edu.pk` };
const LEARNER = { name: 'Ayesha Khan', email: `ayesha.${run}@nust.edu.pk` };

test.describe.configure({ mode: 'serial' });

/** Save the page at both widths. `ready` runs after each resize/reload so the page is settled. */
async function shoot(page: Page, name: string, path: string | null, ready?: (p: Page) => Promise<void>) {
  for (const [label, size] of [
    ['desktop', DESKTOP],
    ['mobile', PHONE],
  ] as const) {
    await page.setViewportSize(size);
    if (path) await page.goto(path, { waitUntil: 'networkidle' });
    if (ready) await ready(page);
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(OUT, `${name}-${label}.png`) });
  }
  await page.setViewportSize(DESKTOP);
}

async function signUp(page: Page, who: { name: string; email: string }, role: 'Learner' | 'Instructor') {
  await page.goto('/signup');
  if (role === 'Instructor') await page.getByRole('radio', { name: 'Instructor' }).click();
  await page.getByLabel('Full name').fill(who.name);
  await page.getByLabel('Email').fill(who.email);
  await page.getByLabel(/University/).fill('NUST SEECS');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
}

async function logIn(page: Page, email: string, password: string) {
  await page.context().clearCookies();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}

async function editFile(page: Page, id: string, path: string, change: (s: string) => string) {
  const res = await page.request.get(`/api/attempts/${id}/file?path=${encodeURIComponent(path)}`);
  const cur = (await res.json()).content as string;
  await page.request.put(`/api/attempts/${id}/files`, { data: { path, content: change(cur) } });
}

const engine = async (page: Page, id: string) =>
  (await (await page.request.get(`/api/attempts/${id}`)).json()).engine as {
    state: string;
    canFinish: boolean;
  };

async function startAttempt(page: Page, slug: string) {
  await page.goto(`/scenarios/${slug}`);
  await page.getByRole('button', { name: '▶ Start attempt' }).click();
  await expect(page).toHaveURL(/\/attempts\/\w+$/, { timeout: 60_000 });
  await expect(page.locator('.cm-content')).toBeVisible();
  return page.url().split('/').pop()!;
}

const fixDiscount = (s: string) =>
  s.replace('order.total > DISCOUNT_THRESHOLD', 'order.total >= DISCOUNT_THRESHOLD');

let joinCode = '';
let assignmentId = '';
let firstAttempt = '';

test('public pages', async ({ page }) => {
  await shoot(page, '01-home', '/');
  await shoot(page, '02-signup', '/signup');
  await shoot(page, '03-login', '/login');
  await shoot(page, '04-forgot-password', '/forgot-password');
});

test('instructor sets up a class and an assignment', async ({ page }) => {
  await signUp(page, TEACHER, 'Instructor');
  await expect(page).toHaveURL(/\/instructor$/);
  const tour = page.getByRole('button', { name: 'Skip tour' });
  if (await tour.isVisible().catch(() => false)) await tour.click();
  const cohort = await (
    await page.request.post('/api/instructor/cohorts', { data: { name: 'CS344 Section A' } })
  ).json();
  joinCode = cohort.joinCode;
  const due = new Date(Date.now() + 7 * 864e5).toISOString();
  const assigned = await (
    await page.request.post(`/api/instructor/cohorts/${cohort.id}/assignments`, {
      data: { scenario: 'discount-bug', dueAt: due, randomiseFaults: true },
    })
  ).json();
  assignmentId = assigned.assignments[0].id;
  expect(joinCode).toBeTruthy();
});

test('learner: dashboard, catalogue, brief, workspace incident, debrief', async ({ page }) => {
  await signUp(page, LEARNER, 'Learner');
  await expect(page).toHaveURL(/\/dashboard/);
  await shoot(page, '05-onboarding-tour', null, async (p) => {
    await expect(p.getByRole('dialog', { name: 'Welcome to Prodlike' })).toBeVisible();
  });
  await page.getByRole('button', { name: 'Skip tour' }).click();
  expect((await page.request.post('/api/cohorts/join', { data: { code: joinCode } })).ok()).toBe(true);

  await shoot(page, '06-dashboard', '/dashboard');
  await shoot(page, '07-catalogue', '/scenarios');
  await shoot(page, '08-catalogue-filtered', '/scenarios?difficulty=intermediate');
  await shoot(page, '09-brief', '/scenarios/discount-bug');

  // Attempt 1: fix the code but ship the risky payments config straight to everyone -> incident.
  firstAttempt = await startAttempt(page, 'discount-bug');
  const id = firstAttempt;
  await editFile(page, id, 'src/discount.js', fixDiscount);
  await page.reload({ waitUntil: 'networkidle' });
  await shoot(page, '10-workspace-editor', null, async (p) => {
    await expect(p.locator('.cm-content')).toBeVisible();
  });
  await page.request.post(`/api/attempts/${id}/tests`);
  await page.request.post(`/api/attempts/${id}/deploy`, {
    data: { message: 'fix discount boundary', strategy: 'direct' },
  });
  await expect.poll(async () => (await engine(page, id)).state, { timeout: 120_000 }).toBe('INCIDENT_ACTIVE');
  await page.reload({ waitUntil: 'networkidle' });
  await shoot(page, '11-workspace-incident-alert', null, async (p) => {
    await expect(p.locator('.cm-content')).toBeVisible();
    await p.waitForTimeout(1500);
  });
  await page.getByRole('tab', { name: 'System Map' }).click();
  await shoot(page, '12-workspace-incident-3d-map', null, async (p) => {
    await p.waitForTimeout(2500);
  });
  await page.getByRole('group', { name: 'Map view' }).getByRole('button', { name: '2D' }).click();
  await shoot(page, '12b-workspace-incident-2d-map', null, async (p) => {
    await p.waitForTimeout(800);
  });
  await page.request.post(`/api/attempts/${id}/rollback`);
  await expect.poll(async () => (await engine(page, id)).canFinish, { timeout: 120_000 }).toBe(true);
  expect((await page.request.post(`/api/attempts/${id}/finish`)).status()).toBe(200);
  await shoot(page, '13-debrief', `/attempts/${id}/debrief`);

  // Attempt 2: read the release, fix the config before shipping, canary -> no incident, higher score.
  const id2 = await startAttempt(page, 'discount-bug');
  await editFile(page, id2, 'src/discount.js', fixDiscount);
  await editFile(page, id2, 'deploy/payments.env', (s) =>
    s.replace(/^PAYMENT_TIMEOUT_MS=\d+$/m, 'PAYMENT_TIMEOUT_MS=5000'),
  );
  await page.request.post(`/api/attempts/${id2}/tests`);
  await page.request.post(`/api/attempts/${id2}/deploy`, {
    data: { message: 'fix + safe timeout', strategy: 'canary' },
  });
  await expect.poll(async () => (await engine(page, id2)).canFinish, { timeout: 120_000 }).toBe(true);
  expect((await page.request.post(`/api/attempts/${id2}/finish`)).status()).toBe(200);

  await shoot(page, '14-progress', '/progress');
  await shoot(page, '15-settings', '/settings');
  await shoot(page, '06b-dashboard-with-history', '/dashboard');
});

test('instructor pages', async ({ page }) => {
  await logIn(page, TEACHER.email, PASSWORD);
  await shoot(page, '20-instructor-dashboard', '/instructor');
  await shoot(page, '21-classes', '/instructor/cohorts');
  await shoot(page, '22-reports', '/instructor/reports');
  await shoot(page, '23-assignment-results', `/instructor/assignments/${assignmentId}`);
  await shoot(page, '24-learner-attempt', `/instructor/attempts/${firstAttempt}`);
  await shoot(page, '25-scenario-builder', '/instructor/builder');
  await page.goto('/instructor');
  await page.getByRole('button', { name: 'Assign scenario' }).click();
  await shoot(page, '26-assign-dialog', null, async (p) => {
    await expect(p.getByRole('dialog', { name: 'Assign a scenario' })).toBeVisible();
  });
});

test('admin pages', async ({ page }) => {
  await logIn(page, ADMIN.email, ADMIN.password);
  await shoot(page, '30-admin-publish', '/admin');
  await shoot(page, '31-admin-users', '/admin/users');
  await shoot(page, '32-admin-sandboxes', '/admin/sandboxes');
});
