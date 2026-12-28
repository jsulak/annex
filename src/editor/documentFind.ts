import { StateEffect, StateField, type Text } from '@codemirror/state';
import { SearchCursor } from '@codemirror/search';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';

export interface FindMatch {
  from: number;
  to: number;
}

export function findMatches(doc: Text, query: string): FindMatch[] {
  if (!query) return [];
  const matches: FindMatch[] = [];
  const cursor = new SearchCursor(doc, query, 0, doc.length, (text) => text.toLowerCase());
  while (!cursor.next().done) {
    const { from, to, precise } = cursor.value;
    if (precise) matches.push({ from, to });
  }
  return matches;
}

export const setFindMatches = StateEffect.define<{ matches: FindMatch[]; active: number }>();

const matchMark = Decoration.mark({ class: 'cm-find-match' });
const activeMark = Decoration.mark({ class: 'cm-find-match cm-find-active' });

export const documentFindField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decorations, transaction) {
    let updated = decorations.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (effect.is(setFindMatches)) {
        updated = Decoration.set(effect.value.matches.map(({ from, to }, index) =>
          (index === effect.value.active ? activeMark : matchMark).range(from, to)), true);
      }
    }
    return updated;
  },
  provide: (field) => EditorView.decorations.from(field),
});
