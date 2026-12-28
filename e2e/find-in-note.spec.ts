import { test, expect } from './fixtures';

const id = '209912280001';
const body = '# Find fixture\n\nAlpha one alpha two ALPHA three.\n\nA **formatted** phrase and [alpha link](https://example.com).\n\nSoft line\nbreaks are visible as spaces.';

test.beforeEach(async ({ page, request }) => {
  expect((await request.put(`/api/v1/notes/${id}`, {
    data: { body, filename: `${id} Find fixture.md` },
  })).ok()).toBeTruthy();
  await page.goto(`/note/${id}`);
  await expect(page.locator('.cm-content')).toContainText('Alpha one');
});

test.afterEach(async ({ request }) => {
  await request.delete(`/api/v1/notes/${id}`);
});

test('hidden until activated, incremental matching, wrapping and Escape', async ({ page }) => {
  const input = page.getByRole('searchbox', { name: 'Find in note' });
  await expect(input).toHaveCount(0);
  await page.locator('.cm-content').press('ControlOrMeta+Home');
  await page.keyboard.press('ControlOrMeta+f');
  await expect(input).toBeFocused();
  await input.fill('alp');
  await expect(page.getByRole('status')).toHaveText('1 of 4');
  await expect(page.locator('.cm-find-match')).toHaveCount(4);
  await input.fill('alpha two');
  await expect(page.getByRole('status')).toHaveText('1 of 1');
  await input.fill('alpha');
  await input.press('Enter');
  await expect(page.getByRole('status')).toHaveText('2 of 4');
  await input.press('Shift+Enter');
  await input.press('Shift+Enter');
  await expect(page.getByRole('status')).toHaveText('4 of 4');
  await input.press('Escape');
  await expect(input).toHaveCount(0);
  await expect(page.locator('.cm-find-match')).toHaveCount(0);
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.locator('.cm-content')).toContainText('Alpha one');
});

test('matches unsaved text and keeps the omnibar query independent', async ({ page }) => {
  await page.locator('#search-input').fill('Find fixture');
  await expect(page.locator('#note-list').getByText('202401151432 Sample Note')).toHaveCount(0);
  await page.locator('#note-list').getByText(`${id} Find fixture`).click();
  await expect(page.locator('.cm-content')).toContainText('Alpha one');
  await page.locator('.cm-content').press('ControlOrMeta+End');
  await page.keyboard.insertText('\nalpha extra');
  await expect(page.locator('.cm-content')).toContainText('alpha extra');
  await page.keyboard.press('ControlOrMeta+f');
  const input = page.getByRole('searchbox', { name: 'Find in note' });
  await input.fill('alpha');
  await expect(page.getByRole('status')).toContainText('of 5');
  await input.fill('no such match');
  await expect(page.getByRole('status')).toHaveText('No matches');
  await input.press('Escape');
  await expect(page.locator('#search-input')).toHaveValue('Find fixture');
  await expect(page.locator('.cm-content')).toContainText('alpha extra');
  await expect(page.locator('.cm-search-highlight').first()).toBeVisible();
});

test('preview and split search rendered text across inline formatting', async ({ page }) => {
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await page.keyboard.press('ControlOrMeta+f');
  const input = page.getByRole('searchbox', { name: 'Find in note' });
  await input.fill('formatted phrase');
  await expect(page.getByRole('status')).toHaveText('1 of 1');
  await expect(page.locator('.preview-content .find-match')).toHaveCount(2);
  await input.fill('soft line breaks');
  await expect(page.getByRole('status')).toHaveText('1 of 1');
  await input.fill('alpha');
  await expect(page.getByRole('status')).toHaveText('1 of 4');
  await input.press('Enter');
  await expect(page.getByRole('status')).toHaveText('2 of 4');
  await page.getByRole('button', { name: 'Split', exact: true }).click();
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+f');
  await expect(input).toBeFocused();
  await expect(page.locator('.cm-find-match')).toHaveCount(4);
  await expect(page.locator('.preview-content .find-match')).toHaveCount(0);
  await page.getByRole('button', { name: 'Close find' }).click();
  await expect(input).toHaveCount(0);
});

test('find begins at the cursor and Cmd/Ctrl+G navigates; switching notes closes it', async ({ page }) => {
  const editor = page.locator('.cm-content');
  await editor.press('ControlOrMeta+Home');
  await editor.press('ArrowDown');
  await editor.press('ArrowDown');
  await editor.press('ArrowRight');
  await page.keyboard.press('ControlOrMeta+f');
  const input = page.getByRole('searchbox', { name: 'Find in note' });
  await input.fill('alpha');
  await expect(page.getByRole('status')).toHaveText('2 of 4');
  await page.keyboard.press('ControlOrMeta+Shift+g');
  await expect(page.getByRole('status')).toHaveText('1 of 4');
  await page.keyboard.press('ControlOrMeta+g');
  await expect(page.getByRole('status')).toHaveText('2 of 4');
  await page.locator('#note-list').getByText('202401151432 Sample Note').click();
  await expect(input).toHaveCount(0);
  await page.locator('#note-list').getByText(`${id} Find fixture`).click();
  await expect(input).toHaveCount(0);
});

test('mobile find button opens the hidden bar and allows touch navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const input = page.getByRole('searchbox', { name: 'Find in note' });
  await expect(input).toHaveCount(0);
  await page.getByRole('button', { name: 'Find in note', exact: true }).click();
  await expect(input).toBeFocused();
  await input.fill('alpha');
  await expect(page.getByRole('status')).toHaveText('1 of 4');
  await page.getByRole('button', { name: 'Next match' }).click();
  await expect(page.getByRole('status')).toHaveText('2 of 4');
  await page.getByRole('button', { name: 'Close find' }).click();
  await expect(input).toHaveCount(0);
});
