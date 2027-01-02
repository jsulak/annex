import { test, expect } from './fixtures';

test.describe.configure({ mode: 'serial' });

let idCounter = 0;
function nextId(): string {
  idCounter++;
  const hh = String(Math.floor(idCounter / 60)).padStart(2, '0');
  const mm = String(idCounter % 60).padStart(2, '0');
  return `20990201${hh}${mm}`;
}

test.describe('Search — filtering and results', () => {
  test('search by unique body text shows matching note only', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    await page.locator('#search-input').fill('xylophoneUnicorn42');

    await expect(page.locator('#note-list').getByText('202401151433 Second Note')).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('#note-list').getByText('202401151432 Sample Note')).not.toBeVisible();
  });

  test('search by title text finds the note', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    await page.locator('#search-input').fill('Sample Note');

    await expect(page.locator('#note-list').getByText('202401151432 Sample Note')).toBeVisible({ timeout: 5_000 });
  });

  test('search is case-insensitive', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    await page.locator('#search-input').fill('XYLOPHONEUNICORN42');

    await expect(page.locator('#note-list').getByText('202401151433 Second Note')).toBeVisible({ timeout: 5_000 });
  });

  test('search by filename prefix finds non-numeric note', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    await page.locator('#search-input').fill('runx');

    await expect(page.locator('#note-list').getByText('runx Test Note')).toBeVisible({ timeout: 5_000 });
  });

  test('search with no matches shows empty state', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    await page.locator('#search-input').fill('zzNoSuchNoteEver99');

    await expect(page.getByText('No results found.')).toBeVisible({ timeout: 5_000 });
  });

  test('search by #tag finds notes with that tag', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    await page.locator('#search-input').fill('#test');

    await expect(page.locator('#note-list').getByText('202401151432 Sample Note')).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('#note-list').getByText('202401151434 Third Note')).toBeVisible();
  });

  test('prefix search matches partial words', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    // "xylophone" is a prefix of "xylophoneUnicorn42"
    await page.locator('#search-input').fill('xylophone');

    await expect(page.locator('#note-list').getByText('202401151433 Second Note')).toBeVisible({ timeout: 5_000 });
  });
});

test.describe('Search — clearing and navigation', () => {
  for (const mode of ['Edit', 'Preview', 'Split']) {
    test(`Escape dismisses highlights before leaving the note in ${mode}`, async ({ page }) => {
      await page.goto('/');
      const search = page.locator('#search-input');
      const result = page.locator('#note-list').getByText('202401151433 Second Note');
      const other = page.locator('#note-list').getByText('202401151432 Sample Note');
      await expect(other).toBeVisible();
      await search.fill('xylophoneUnicorn42');
      await expect(other).toHaveCount(0);
      await result.click();
      if (mode !== 'Edit') await page.getByRole('button', { name: mode, exact: true }).click();
      const marks = page.locator('.cm-search-highlight, .preview-content mark.search-highlight');
      await expect(marks).toHaveCount(mode === 'Split' ? 2 : 1);
      const pane = page.locator(mode === 'Preview' ? '.preview-content' : '.cm-content');
      await pane.press('Escape');
      await expect(pane).toBeFocused();
      await expect(marks).toHaveCount(0);
      await expect(search).toHaveValue('xylophoneUnicorn42');
      await expect(other).toHaveCount(0);

      await page.keyboard.press('Escape');
      await expect(search).toBeFocused();
      await expect(pane).toHaveCount(0);
      await result.click();
      await expect(marks.first()).toBeVisible();
    });
  }

  test('clearing search with Escape restores full list', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    // Search to filter
    await page.locator('#search-input').fill('xylophoneUnicorn42');
    await expect(page.locator('#note-list').getByText('202401151433 Second Note')).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('#note-list').getByText('202401151432 Sample Note')).not.toBeVisible();

    // Press Escape to clear
    await page.locator('#search-input').press('Escape');

    // All notes should be visible again
    await expect(page.locator('#note-list').getByText('202401151432 Sample Note')).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('#note-list').getByText('202401151433 Second Note')).toBeVisible();
    await expect(page.locator('#note-list').getByText('202401151434 Third Note')).toBeVisible();
  });

  test('emptying search input restores full list', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    await page.locator('#search-input').fill('xylophoneUnicorn42');
    await expect(page.locator('#note-list').getByText('202401151433 Second Note')).toBeVisible({ timeout: 5_000 });

    // Clear by filling empty string
    await page.locator('#search-input').fill('');

    await expect(page.locator('#note-list').getByText('202401151432 Sample Note')).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('#note-list').getByText('202401151433 Second Note')).toBeVisible();
  });

  test('clicking a search result opens the note', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    await page.locator('#search-input').fill('xylophoneUnicorn42');
    const result = page.locator('#note-list > div').filter({ hasText: '202401151433 Second Note' });
    await expect(result).toBeVisible({ timeout: 5_000 });

    await result.click();
    await expect(page).toHaveURL(/\/note\/202401151433/, { timeout: 5_000 });

    const editor = page.locator('.cm-content');
    await expect(editor).toBeVisible({ timeout: 5_000 });
    await expect(editor).toContainText('xylophoneUnicorn42');
  });

  test('search persists while navigating notes', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    // Use a very specific search term that only matches one seed note
    await page.locator('#search-input').fill('xylophoneUnicorn42');
    await expect(page.locator('#note-list').getByText('202401151433 Second Note')).toBeVisible({ timeout: 5_000 });

    // Click on the result
    await page.locator('#note-list').getByText('202401151433 Second Note').click();
    await expect(page.locator('.cm-content')).toBeVisible({ timeout: 5_000 });

    // The search input should still have the query
    await expect(page.locator('#search-input')).toHaveValue('xylophoneUnicorn42');

    // Other notes should not be in the list (search is active)
    await expect(page.locator('#note-list').getByText('202401151432 Sample Note')).not.toBeVisible();
  });
});

test.describe('Search — keyboard shortcuts', () => {
  test('Cmd+L focuses the search input', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    // Click away from search to unfocus
    await page.locator('#note-list').getByText('202401151432 Sample Note').click();
    await expect(page.locator('.cm-content')).toBeVisible({ timeout: 5_000 });

    // Cmd+L should focus search
    await page.keyboard.press('Meta+l');
    await expect(page.locator('#search-input')).toBeFocused();
  });

  test('/ key focuses search when not editing', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    // Click on body to make sure we're not in any input
    await page.locator('body').click();

    // Press / to focus search
    await page.keyboard.press('/');
    await expect(page.locator('#search-input')).toBeFocused();
  });

  test('ArrowDown from search focuses note list', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('#note-list > div').first()).toBeVisible({ timeout: 5_000 });

    await page.locator('#search-input').focus();
    await page.keyboard.press('ArrowDown');

    await expect(page.locator('#note-list')).toBeFocused();
  });

  test('Enter on empty search results creates a new note with that title', async ({ page, request }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    // Wait for notes to load first
    await expect(page.locator('#note-list > div').first()).toBeVisible({ timeout: 5_000 });

    // Type a term that yields no results
    await page.locator('#search-input').fill('zzBrandNewNoteTitle99');
    await expect(page.getByText('No results found.')).toBeVisible({ timeout: 5_000 });

    // Press Enter — should create a note
    await page.locator('#search-input').press('Enter');

    // Editor should open with the new note content (title as H1)
    await expect(page.locator('.cm-editor')).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('.cm-content')).toContainText('zzBrandNewNoteTitle99', { timeout: 5_000 });

    // Search should have been cleared
    await expect(page.locator('#search-input')).toHaveValue('');

    // Cleanup: delete the created note via API using the URL
    const url = page.url();
    const idMatch = url.match(/\/note\/(\d+)/);
    if (idMatch) {
      await request.delete(`/api/v1/notes/${idMatch[1]}`);
    }
  });
});

test.describe('Search — hashtag as tag search', () => {
  test('searching #test finds notes with that tag', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    await page.locator('#search-input').fill('#test');

    // Sample Note and Third Note both have #test in their body
    await expect(page.locator('#note-list').getByText('202401151432 Sample Note')).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('#note-list').getByText('202401151434 Third Note')).toBeVisible();
  });

  test('searching #second-tag finds the note with that tag', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    await page.locator('#search-input').fill('#second-tag');

    // Third Note has #second-tag and should appear in results
    await expect(page.locator('#note-list').getByText('202401151434 Third Note')).toBeVisible({ timeout: 5_000 });
  });

  test('searching #architecture excludes plain architecture mentions', async ({ page, request }) => {
    const taggedId = nextId();
    const plainId = nextId();

    await request.put(`/api/v1/notes/${taggedId}`, {
      data: { body: '# Tagged Architecture\n\n#architecture systems note.' },
    });
    await request.put(`/api/v1/notes/${plainId}`, {
      data: { body: '# Plain Architecture\n\nThis mentions architecture without a tag.' },
    });

    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });
    await page.locator('#search-input').fill('#architecture');

    await expect(page.locator('#note-list').getByText(`${taggedId} Untitled`)).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('#note-list').getByText(`${plainId} Untitled`)).not.toBeVisible();

    await request.delete(`/api/v1/notes/${taggedId}`);
    await request.delete(`/api/v1/notes/${plainId}`);
  });

  test('searching #reference-key finds definitions and citations, not plain mentions', async ({ page, request }) => {
    const definitionId = nextId();
    const citationId = nextId();
    const plainId = nextId();

    await request.put(`/api/v1/notes/${definitionId}`, {
      data: {
        body: '# Reference Definition\n\n[#drucker1967]: Peter Drucker (1967): _The Effective Executive_.',
      },
    });
    await request.put(`/api/v1/notes/${citationId}`, {
      data: { body: '# Reference Citation\n\nThis matters [54][#drucker1967].' },
    });
    await request.put(`/api/v1/notes/${plainId}`, {
      data: { body: '# Plain Mention\n\nThis mentions drucker1967 as text only.' },
    });

    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });
    await page.locator('#search-input').fill('#drucker1967');

    await expect(page.locator('#note-list').getByText(`${definitionId} Untitled`)).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('#note-list').getByText(`${citationId} Untitled`)).toBeVisible();
    await expect(page.locator('#note-list').getByText(`${plainId} Untitled`)).not.toBeVisible();

    await request.delete(`/api/v1/notes/${definitionId}`);
    await request.delete(`/api/v1/notes/${citationId}`);
    await request.delete(`/api/v1/notes/${plainId}`);
  });

  test('search hashtag autocomplete suggests both tags and references', async ({ page, request }) => {
    const referenceId = nextId();
    const tagId = nextId();

    await request.put(`/api/v1/notes/${referenceId}`, {
      data: {
        body: '# Drucker Source\n\n[#drucker1967]: Peter Drucker (1967): _The Effective Executive_.',
      },
    });
    await request.put(`/api/v1/notes/${tagId}`, {
      data: { body: '# Drucker Tag\n\n#drucker-reading' },
    });

    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });
    await page.locator('#search-input').fill('#druck');

    const listbox = page.getByRole('listbox', { name: 'Search hashtag suggestions' });
    await expect(listbox).toBeVisible({ timeout: 5_000 });
    await expect(listbox.getByRole('option').filter({ hasText: '#drucker1967' })).toContainText('reference');
    await expect(listbox.getByRole('option').filter({ hasText: '#drucker-reading' })).toContainText('tag');

    await request.delete(`/api/v1/notes/${referenceId}`);
    await request.delete(`/api/v1/notes/${tagId}`);
  });

  test('search hashtag autocomplete replaces only the current token', async ({ page, request }) => {
    const matchingId = nextId();
    const refOnlyId = nextId();
    const sourceId = nextId();

    await request.put(`/api/v1/notes/${matchingId}`, {
      data: { body: '# Matching Citation\n\nleadership [54][#drucker1967].' },
    });
    await request.put(`/api/v1/notes/${refOnlyId}`, {
      data: { body: '# Reference Only\n\n[55][#drucker1967].' },
    });
    await request.put(`/api/v1/notes/${sourceId}`, {
      data: {
        body: '# Drucker Source\n\n[#drucker1967]: Peter Drucker (1967): _The Effective Executive_.',
      },
    });

    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });
    await page.locator('#search-input').fill('leadership #dru');

    const option = page
      .getByRole('listbox', { name: 'Search hashtag suggestions' })
      .getByRole('option')
      .filter({ hasText: '#drucker1967' })
      .first();
    await expect(option).toBeVisible({ timeout: 5_000 });
    await option.click();

    await expect(page.locator('#search-input')).toHaveValue('leadership #drucker1967');
    await expect(page.locator('#note-list').getByText(`${matchingId} Untitled`)).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('#note-list').getByText(`${refOnlyId} Untitled`)).not.toBeVisible();

    await request.delete(`/api/v1/notes/${matchingId}`);
    await request.delete(`/api/v1/notes/${refOnlyId}`);
    await request.delete(`/api/v1/notes/${sourceId}`);
  });
});

test.describe('Search — debounce behavior', () => {
  test('typing triggers search after debounce without pressing Enter', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#search-input')).toBeVisible({ timeout: 10_000 });

    // Type character by character (simulating real typing)
    await page.locator('#search-input').click();
    await page.keyboard.type('xylophoneUnicorn42', { delay: 20 });

    // Should eventually show results without pressing Enter
    await expect(page.locator('#note-list').getByText('202401151433 Second Note')).toBeVisible({ timeout: 5_000 });
  });
});
