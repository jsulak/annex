import { test, expect } from './fixtures';

const id = '209912290005';

test.beforeEach(async ({ page, request }) => {
  const body = '# Line fixture\n\nThird line\n\nFifth line';
  expect((await request.put(`/api/v1/notes/${id}`, {
    data: { body, filename: `${id} Line fixture.md` },
  })).ok()).toBeTruthy();
  await page.goto(`/note/${id}`);
  await expect(page.locator('.cm-content')).toContainText('Fifth line');
});

test.afterEach(async ({ request }) => {
  await request.delete(`/api/v1/notes/${id}`);
});

test('Go to Line counts blank lines and places the cursor at the start of the line', async ({ page }) => {
  const editor = page.locator('.cm-content');
  await editor.press('Meta+g');
  const dialog = page.getByRole('dialog', { name: 'Go to line' });
  const input = dialog.getByRole('spinbutton');
  await expect(input).toBeFocused();
  await input.fill('3');
  await input.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(editor).toBeFocused();
  await page.keyboard.press('Shift+ArrowRight');
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe('T');
  await page.keyboard.press('Meta+g');
  await expect(input).toHaveValue('3');
  await input.fill('999');
  await input.press('Enter');
  await expect(input).toBeVisible();
  await input.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(editor).toBeFocused();
});

test('Preview stays open on cancel and switches to the source on confirmation', async ({ page }) => {
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const input = page.getByRole('spinbutton');
  await page.keyboard.press('Control+g');
  await expect(input).toBeFocused();
  await input.press('Escape');
  await expect(page.locator('.preview-content')).toBeVisible();
  await page.keyboard.press('Control+g');
  await input.fill('5');
  await input.press('Enter');
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.keyboard.press('Control+g');
  await expect(input).toHaveValue('5');
});

test('Split scrolls to a new line in the live editor and keeps Preview', async ({ page }) => {
  await page.getByRole('button', { name: 'Split', exact: true }).click();
  const editor = page.locator('.cm-content');
  await editor.press('ControlOrMeta+End');
  await page.keyboard.insertText('\n'.repeat(200) + 'Last line');
  await editor.press('ControlOrMeta+Home');
  await expect(editor.getByText('Last line')).not.toBeInViewport();
  await page.keyboard.press('ControlOrMeta+g');
  const input = page.getByRole('spinbutton');
  await input.fill('205');
  await input.press('Enter');
  await expect(editor).toBeFocused();
  await expect(editor.getByText('Last line')).toBeInViewport();
  await expect(page.locator('.preview-content')).toBeVisible();
});
