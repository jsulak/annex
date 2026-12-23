export interface NoteIndex {
  id: string;
  filename: string;
  title: string;
  metadataTitle?: string;
  snippet: string;
  tags: string[];
  links: string[];
  references: ReferenceEntry[];
  createdAt: string;
  modifiedAt: string;
}

export interface NoteDetail extends NoteIndex {
  body: string;
  etag: string;
}

export interface ReferenceEntry {
  key: string;
  text: string;
  raw: string;
}

/** Extract note ID from filename: leading 12-14 digits if present, otherwise filename without .md. */
export function filenameToId(filename: string): string {
  const match = filename.match(/^(\d{12,14})/);
  if (match) return match[1];
  return filename.replace(/\.md$/i, '');
}

/** Convert a 12- or 14-digit ID to an ISO 8601 date string. */
export function idToCreatedAt(id: string): string {
  if (!/^\d{12,14}$/.test(id)) return '';
  const year = id.slice(0, 4);
  const month = id.slice(4, 6);
  const day = id.slice(6, 8);
  const hour = id.slice(8, 10);
  const minute = id.slice(10, 12);
  const second = id.length >= 14 ? id.slice(12, 14) : '00';
  const d = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}`);
  if (isNaN(d.getTime())) return '';
  return d.toISOString();
}

/** First `# heading` line, or title portion of filename (without ID prefix and .md). */
export function extractTitle(body: string, filename: string): string {
  const match = body.match(/^#\s+(.+)$/m);
  if (match) return match[1].trim();
  // Fallback: strip ID prefix and extension from filename
  return filename.replace(/^\d{12,14}\s*/, '').replace(/\.md$/i, '').trim() || filename;
}

/** First 120 chars of body after the title line. */
export function extractSnippet(body: string): string {
  const lines = body.split('\n');
  // Skip leading blank lines and the first heading
  let start = 0;
  for (let i = 0; i < lines.length; i++) {
    if (/^#\s+/.test(lines[i])) {
      start = i + 1;
      break;
    }
    if (lines[i].trim() !== '') {
      start = i;
      break;
    }
  }
  const rest = lines.slice(start).join('\n').trim();
  return rest.slice(0, 120);
}

/** All #hashtag matches (exclude ## headings). */
export function extractTags(body: string): string[] {
  const tags = new Set<string>();
  // Match #tag that is preceded by start-of-line or whitespace, not ## headings
  const re = /(?:^|\s)#([a-zA-Z][\w-]*)/g;
  let match;
  while ((match = re.exec(body)) !== null) {
    tags.add(match[1].toLowerCase());
  }
  return [...tags];
}

/** All [[wikilink]] targets. */
export function extractLinks(body: string): string[] {
  const links = new Set<string>();
  const re = /\[\[([^\]]+)\]\]/g;
  let match;
  while ((match = re.exec(body)) !== null) {
    links.add(match[1].trim());
  }
  return [...links];
}

/** All reference definition lines like `[#key]: Reference text`. */
export function extractReferences(body: string): ReferenceEntry[] {
  const references = new Map<string, ReferenceEntry>();
  const re = /^\s*\[#([^\]\s]+)\]:\s*(.+?)\s*$/gm;
  let match;
  while ((match = re.exec(body)) !== null) {
    const key = match[1].trim();
    const text = match[2].trim();
    const lookupKey = key.toLowerCase();
    if (!references.has(lookupKey)) {
      references.set(lookupKey, {
        key,
        text,
        raw: `[#${key}]: ${text}`,
      });
    }
  }
  return [...references.values()];
}

/** Parse a note file into a NoteIndex object. */
export function parseNote(filename: string, body: string, mtime: Date): NoteIndex {
  const id = filenameToId(filename);
  const createdFromId = idToCreatedAt(id);
  return {
    id,
    filename,
    title: extractTitle(body, filename),
    metadataTitle: body.match(/^title:[ \t]*(\S[^\r\n]*)/im)?.[1].trim(),
    snippet: extractSnippet(body),
    tags: extractTags(body),
    links: extractLinks(body),
    references: extractReferences(body),
    createdAt: createdFromId || mtime.toISOString(),
    modifiedAt: mtime.toISOString(),
  };
}
