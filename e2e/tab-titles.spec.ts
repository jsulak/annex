import { test, expect } from './fixtures';

test('automatic tab titles prefer Title metadata and follow saved changes', async ({ page, request }) => {
  const id = '209901050000';
  const url = `/api/v1/notes/${id}`;
  const filename = `${id} Filename Fallback.md`;
  const created = await request.put(url, {
    data: { filename, body: 'Title:\t\tMetadata Title\n\n# Heading Fallback\n' },
  });
  expect(created.ok()).toBe(true);

  try {
    await page.goto('/');
    await page.locator('#note-list').getByText(`${id} Filename Fallback`).click();
    await expect(page.locator('.cm-content')).toContainText('Metadata Title');
    await page.keyboard.press('ControlOrMeta+t');
    const metadataTab = page.getByTitle('Metadata Title', { exact: true });
    await expect(metadataTab).toBeVisible();

    // Reopen the note and save an edited metadata title.
    await metadataTab.click();
    const editor = page.locator('.cm-content');
    await expect(editor).toContainText('Metadata Title');
    await editor.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText('Title: Updated Metadata\n\n# Heading Fallback\n');
    await page.keyboard.press('ControlOrMeta+s');
    await expect(page.getByTitle('Updated Metadata', { exact: true })).toBeVisible();

    // Change the note in another session and verify the remaining fallbacks.
    expect((await request.put(url, { data: { body: 'Title: \t\n# Heading Fallback' } })).ok()).toBe(true);
    await expect(page.getByTitle('Heading Fallback', { exact: true })).toBeVisible();
    expect((await request.put(url, { data: { body: 'Plain text.' } })).ok()).toBe(true);
    await expect(page.getByTitle('Filename Fallback', { exact: true })).toBeVisible();
  } finally {
    await request.delete(url);
  }
});
