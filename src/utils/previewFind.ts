import { Text as EditorText } from '@codemirror/state';
import { findMatches, type FindMatch } from '../editor/documentFind.js';

// Keep each match within a rendered block, while allowing phrases to cross inline markup.
const blockSelector = 'address,article,aside,blockquote,div,dl,dt,dd,figcaption,figure,h1,h2,h3,h4,h5,h6,li,p,pre,section,td,th';

export function clearPreviewFind(matches: HTMLElement[][]) {
  const parents = new Set<Node>();
  for (const mark of matches.flat()) {
    if (mark.parentNode) parents.add(mark.parentNode);
    mark.replaceWith(...mark.childNodes);
  }
  for (const parent of parents) parent.normalize();
}

// HTML collapses whitespace in prose. Translate the match offsets back to the
// original text nodes so highlighting preserves the document's markup.
function findRenderedMatches(content: string, query: string, preserveWhitespace: boolean): FindMatch[] {
  if (preserveWhitespace) return findMatches(EditorText.of(content.split('\n')), query);
  const offsets = [0];
  let rendered = '';
  let inWhitespace = false;
  for (let i = 0; i < content.length; i++) {
    const whitespace = /[ \t\r\n\f]/.test(content[i]);
    if (whitespace && inWhitespace) offsets[offsets.length - 1] = i + 1;
    else {
      rendered += whitespace ? ' ' : content[i];
      offsets.push(i + 1);
    }
    inWhitespace = whitespace;
  }
  return findMatches(EditorText.of([rendered]), query).map(({ from, to }) => ({
    from: offsets[from],
    to: offsets[to],
  }));
}

export function findPreviewMatches(root: HTMLElement, query: string): HTMLElement[][] {
  if (!query) return [];

  const groups: { block: Element; nodes: Text[] }[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node instanceof Element) {
        if (node.matches('style,script,template,[hidden]')) return NodeFilter.FILTER_REJECT;
        return node.matches('br') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let group: { block: Element; nodes: Text[] } | undefined;
  let node: Node | null;
  while ((node = walker.nextNode())) {
    if (node instanceof Element) {
      group = undefined; // Explicit line break.
      continue;
    }
    const text = node as Text;
    if (!text.length) continue;
    const block = text.parentElement?.closest(blockSelector) ?? root;
    if (group?.block === block) group.nodes.push(text);
    else {
      group = { block, nodes: [text] };
      groups.push(group);
    }
  }

  const results: HTMLElement[][] = [];
  for (const { block, nodes } of groups) {
    const content = nodes.map((text) => text.data).join('');
    const matches = findRenderedMatches(content, query, block.matches('pre'));
    const marks = matches.map(() => [] as HTMLElement[]);
    let offset = 0;
    let matchIndex = 0;
    for (const text of nodes) {
      const end = offset + text.length;
      while (matchIndex < matches.length && matches[matchIndex].to <= offset) matchIndex++;
      const fragments: { from: number; to: number; index: number }[] = [];
      for (let i = matchIndex; i < matches.length && matches[i].from < end; i++) {
        fragments.push({ from: Math.max(0, matches[i].from - offset), to: Math.min(text.length, matches[i].to - offset), index: i });
      }
      // Work backwards so splitting a node never invalidates earlier offsets.
      for (const { from, to, index } of fragments.reverse()) {
        text.splitText(to);
        const matched = text.splitText(from);
        const mark = document.createElement('mark');
        mark.className = 'find-match';
        matched.replaceWith(mark);
        mark.append(matched);
        marks[index].push(mark);
      }
      offset = end;
    }
    results.push(...marks);
  }
  return results;
}
