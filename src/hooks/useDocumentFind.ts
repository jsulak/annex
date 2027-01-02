import { useCallback, useEffect, useRef, useState } from 'react';
import { EditorView } from '@codemirror/view';
import { findMatches, setFindMatches, type FindMatch } from '../editor/documentFind.js';
import { clearPreviewFind, findPreviewMatches } from '../utils/previewFind.js';
import { searchHighlightField } from '../editor/searchHighlight.js';
import { useStore } from '../store/useStore.js';

type Pane = 'edit' | 'preview';
type ViewMode = Pane | 'split';

interface Options {
  noteId: string | null;
  mode: ViewMode;
  body: string;
  filename?: string;
  globalQuery: string;
}

function modalOpen() {
  const state = useStore.getState();
  return state.quickOpenVisible || state.settingsVisible || state.tagsModalVisible ||
    state.keyboardHelpVisible || state.newNoteDialogVisible || state.conflict;
}

export function useDocumentFind({ noteId, mode, body, filename, globalQuery }: Options) {
  const editorRef = useRef<EditorView | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const lineDialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastPane = useRef<Pane>('edit');
  const [session, setSession] = useState<{ noteId: string; pane: Pane } | null>(null);
  const [highlightsDismissed, setHighlightsDismissed] = useState(false);
  const highlightQuery = highlightsDismissed ? '' : globalQuery;
  const [query, setQuery] = useState('');
  const [position, setPosition] = useState({ index: -1, count: 0 });
  const editorMatches = useRef<FindMatch[]>([]);
  const previewMatches = useRef<HTMLElement[][]>([]);
  const anchor = useRef(0);
  const currentIndex = useRef(-1);
  const open = !!session && session.noteId === noteId;
  const pane = mode === 'split' ? session?.pane ?? lastPane.current : mode;

  const activate = useCallback(() => {
    if (!noteId || modalOpen()) return;
    const target = mode === 'split' ? lastPane.current : mode;
    if (!open || target !== pane) {
      anchor.current = target === 'edit' ? editorRef.current?.state.selection.main.from ?? 0 : 0;
      setSession({ noteId, pane: target });
      if (!open) setQuery('');
    }
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [mode, noteId, open, pane]);

  const focusPane = useCallback((target: Pane) => {
    lastPane.current = target;
    if (open && mode === 'split' && pane !== target && noteId) {
      anchor.current = target === 'edit' ? editorRef.current?.state.selection.main.from ?? 0 : 0;
      setSession({ noteId, pane: target });
    }
  }, [mode, noteId, open, pane]);

  const close = useCallback(() => {
    setSession(null);
    setQuery('');
    if (pane === 'edit') editorRef.current?.focus();
    else previewRef.current?.focus({ preventScroll: true });
  }, [pane]);

  const showMatch = useCallback((index: number, navigate: boolean) => {
    const count = pane === 'edit' ? editorMatches.current.length : previewMatches.current.length;
    const active = count ? (index + count) % count : -1;
    currentIndex.current = active;
    setPosition({ index: active, count });
    if (pane === 'edit') {
      const view = editorRef.current;
      if (!view) return;
      const match = editorMatches.current[active];
      view.dispatch({
        effects: [setFindMatches.of({ matches: editorMatches.current, active }),
          ...(match && navigate ? [EditorView.scrollIntoView(match.from, { y: 'center' })] : [])],
        ...(match && navigate ? { selection: { anchor: match.from, head: match.to } } : {}),
      });
    } else {
      previewMatches.current.forEach((marks, i) => {
        for (const mark of marks) mark.classList.toggle('find-active', i === active);
      });
      if (navigate) previewMatches.current[active]?.[0]?.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
  }, [pane]);

  const step = useCallback((direction: number) => {
    showMatch(currentIndex.current + direction, true);
  }, [showMatch]);

  useEffect(() => {
    setHighlightsDismissed(false);
  }, [noteId, globalQuery]);

  // A find session belongs to the open note, and ends when navigating away.
  useEffect(() => {
    setSession(null);
    setQuery('');
  }, [noteId]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (mode !== 'split') {
      lastPane.current = mode;
      setSession((current) => current && current.pane !== mode ? { ...current, pane: mode } : current);
    }
  }, [mode]);

  // Child editor and preview effects have applied the latest document by this point.
  useEffect(() => {
    const editor = editorRef.current;
    const preview = previewRef.current;
    if (!open) return;
    editorMatches.current = [];
    previewMatches.current = [];
    if (pane === 'edit' && editor) {
      editorMatches.current = findMatches(editor.state.doc, query);
      const next = editorMatches.current.findIndex((match) => match.from >= anchor.current);
      showMatch(next < 0 ? 0 : next, !editor.hasFocus);
    } else if (pane === 'preview' && preview) {
      previewMatches.current = findPreviewMatches(preview, query);
      showMatch(0, true);
    } else {
      showMatch(0, false);
    }
    const markedPreview = previewMatches.current;
    return () => {
      if (editor?.dom.isConnected) {
        editor.dispatch({ effects: setFindMatches.of({ matches: [], active: -1 }) });
      }
      clearPreviewFind(markedPreview);
    };
  }, [open, pane, query, body, filename, highlightQuery, mode, showMatch]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (!noteId || modalOpen() || event.isComposing) return;
      const dialog = lineDialogRef.current;
      if (dialog?.open) return;
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      if (mod && !event.altKey && !event.shiftKey && key === 'f') {
        event.preventDefault();
        event.stopPropagation();
        activate();
      } else if (open && (key === 'escape' || (mod && !event.altKey && key === 'g'))) {
        event.preventDefault();
        event.stopPropagation();
        if (key === 'escape') close();
        else step(event.shiftKey ? -1 : 1);
      } else if (dialog && mod && !event.altKey && !event.shiftKey && key === 'g') {
        event.preventDefault();
        event.stopPropagation();
        const state = editorRef.current?.state;
        const input = dialog.querySelector('input')!;
        input.max = String(state?.doc.lines ?? body.split(/\r\n?|\n/).length);
        input.value = state ? String(state.doc.lineAt(state.selection.main.head).number) : '1';
        dialog.showModal();
        input.select();
      } else if (
        key === 'escape' && highlightQuery &&
        !(event.target instanceof HTMLInputElement) &&
        (editorRef.current?.state.field(searchHighlightField).size ||
          previewRef.current?.querySelector('mark.search-highlight'))
      ) {
        event.preventDefault();
        event.stopPropagation();
        setHighlightsDismissed(true);
      }
    };
    // Capture Escape before the omnibar can deselect the note.
    document.addEventListener('keydown', handleKey, true);
    return () => document.removeEventListener('keydown', handleKey, true);
  }, [activate, body, close, highlightQuery, noteId, open, step]);

  return { lineDialogRef, highlightQuery, editorRef, previewRef, inputRef, focusPane, open, query, setQuery, position, activate, close, step };
}
