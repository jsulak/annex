/** A note ID is one encoded path segment. Line references are 1-based Markdown lines. */
export function noteLocation() {
  const match = window.location.pathname.match(/^\/note\/([^/]+)$/);
  if (!match) return null;
  const line = Number(/^#L([1-9]\d*)$/.exec(window.location.hash)?.[1]);
  try {
    return { id: decodeURIComponent(match[1]), line: Number.isSafeInteger(line) ? line : null };
  } catch {
    return null;
  }
}
