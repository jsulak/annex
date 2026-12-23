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

export interface ReferenceEntry {
  key: string;
  text: string;
  raw: string;
}

export interface NoteDetail extends NoteIndex {
  body: string;
  etag: string;
}

export interface SearchResult extends NoteIndex {
  titleMatches: Array<[number, number]>;    // [offset, length]
  snippetMatches: Array<[number, number]>;  // [offset, length]
}
