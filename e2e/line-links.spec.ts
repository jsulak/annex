import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const path = '/note/202401151433';

async function expectLine(page: Page, line: number) {
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+g');
  const input = page.getByRole('spinbutton');
  await expect(input).toHaveValue(String(line));
  await input.press('Escape');
}

test('line links survive reload and browser history without adding a duplicate entry', async ({ page }) => {
  await page.goto(path + '#L5');
  await expectLine(page, 5);
  await expect(page).toHaveURL(path + '#L5');
  await page.reload();
  await expectLine(page, 5);
  await page.locator('#note-list').getByText('202401151432 Sample Note').click();
  await expect(page).toHaveURL('/note/202401151432');
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await page.goBack();
  await expectLine(page, 5);
  await page.goForward();
  await expect(page.locator('.cm-content')).toContainText('Sample Note');
});

test('a link opened while signed out resumes at the line after login', async ({ browser }) => {
  const page = await browser.newPage({ storageState: undefined });
  await page.goto(path + '#L3');
  await page.locator('input[type=password]').fill('testpassword123');
  await page.locator('button[type=submit]').click();
  await expectLine(page, 3);
  await expect(page).toHaveURL(path + '#L3');
  await page.close();
});

test('changing the fragment jumps in the live note without reloading edits', async ({ page, request }) => {
  const id = 'Line Link';
  const api = '/api/v1/notes/' + encodeURIComponent(id);
  const url = '/note/' + encodeURIComponent(id);
  const body = Array.from({ length: 200 }, (_, i) => 'Paragraph ' + (i + 1)).join('\n');
  expect((await request.put(api, { data: { body, filename: id + '.md' } })).ok()).toBeTruthy();
  try {
    await page.goto(url + '#L180');
    await expectLine(page, 180);
    const editor = page.locator('.cm-content');
    await expect(editor.getByText('Paragraph 180', { exact: true })).toBeInViewport();
    await page.keyboard.insertText('Draft ');
    await page.evaluate(() => { location.hash = 'L3'; });
    await expectLine(page, 3);
    await page.goBack();
    await expectLine(page, 180);
    await expect(editor).toContainText('Draft Paragraph 180');
  } finally {
    await page.close();
    await request.delete(api);
  }
});

test('a line fragment in Preview opens the corresponding Markdown source', async ({ page }) => {
  await page.goto(path);
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(page.locator('.preview-content')).toBeVisible();
  await page.evaluate(() => { location.hash = 'L5'; });
  await expectLine(page, 5);
});

test('invalid line links still open the note normally', async ({ page }) => {
  for (const hash of ['#L0', '#L3oops', '#L999999']) {
    await page.goto(path + hash);
    await expect(page.locator('.cm-content')).toContainText('Second Note');
    await page.keyboard.press('ControlOrMeta+g');
    await expect(page.getByRole('spinbutton')).toHaveValue('1');
  }
});
