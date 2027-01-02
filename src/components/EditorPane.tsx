import { useState, useEffect, useEffectEvent, useCallback, useMemo, useRef } from 'react';
import { noteLocation } from '../utils/noteLocation.js';
import { useStore } from '../store/useStore.js';
import { useDocumentFind } from '../hooks/useDocumentFind.js';
import { useAutoSave } from '../hooks/useAutoSave.js';
import type { SaveStatus } from '../hooks/useAutoSave.js';
import type { CompletionProviders } from '../editor/autocomplete.js';
import type { UploadStatus } from '../editor/setup.js';
import CodeMirrorEditor from './CodeMirrorEditor.js';
import Preview from './Preview.js';
import ConflictDialog from './ConflictDialog.js';
import BacklinksPanel from './BacklinksPanel.js';

type ViewMode = 'edit' | 'preview' | 'split';

function SaveIndicator({ status }: { status: SaveStatus }) {
  if (status === 'idle') return null;

  const style: React.CSSProperties = {
    position: 'absolute',
    top: 8,
    right: 70,
    fontSize: '12px',
    fontFamily: 'var(--font-mono)',
    pointerEvents: 'none',
    zIndex: 10,
  };

  switch (status) {
    case 'dirty':
      return <span style={{ ...style, color: 'var(--text-accent)' }}>&bull;</span>;
    case 'saving':
      return <span style={{ ...style, color: 'var(--text-secondary)' }}>Saving...</span>;
    case 'saved':
      return <span style={{ ...style, color: 'var(--text-secondary)' }}>Saved</span>;
    case 'error':
      return <span style={{ ...style, color: 'var(--danger)' }}>Save failed</span>;
    case 'conflict':
      return <span style={{ ...style, color: 'var(--danger)' }}>Conflict</span>;
  }
}

function UploadIndicator({ status, message }: { status: UploadStatus; message?: string }) {
  if (status === 'idle') return null;
  const style: React.CSSProperties = {
    position: 'absolute',
    top: 8,
    right: 16,
    fontSize: '12px',
    fontFamily: 'var(--font-mono)',
    pointerEvents: 'none',
    zIndex: 10,
  };
  if (status === 'uploading') return <span style={{ ...style, color: 'var(--text-secondary)' }}>Uploading...</span>;
  return <span style={{ ...style, color: 'var(--danger)' }}>{message ?? 'Upload failed'}</span>;
}

function ViewModeToggle({
  mode,
  onChange,
}: {
  mode: ViewMode;
  onChange: (mode: ViewMode) => void;
}) {
  const modes: ViewMode[] = ['edit', 'preview', 'split'];
  const labels: Record<ViewMode, string> = {
    edit: 'Edit',
    preview: 'Preview',
    split: 'Split',
  };
  const splitClass = (m: ViewMode) => m === 'split' ? 'view-mode-split' : '';

  return (
    <div
      style={{
        display: 'flex',
        gap: '1px',
        position: 'absolute',
        top: 6,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 10,
        background: 'var(--border)',
        borderRadius: '3px',
        overflow: 'hidden',
      }}
    >
      {modes.map((m) => (
        <button
          key={m}
          className={splitClass(m)}
          onClick={() => onChange(m)}
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '11px',
            padding: '2px 8px',
            border: 'none',
            background: m === mode ? 'var(--bg-selected)' : 'var(--bg-app)',
            color: m === mode ? 'var(--text-primary)' : 'var(--text-secondary)',
            cursor: 'pointer',
          }}
        >
          {labels[m]}
        </button>
      ))}
    </div>
  );
}

export default function EditorPane() {
  const selectedNote = useStore((s) => s.selectedNote);
  const selectedId = useStore((s) => s.selectedId);
  const deselectNote = useStore((s) => s.deselectNote);
  const notes = useStore((s) => s.notes);
  const selectNote = useStore((s) => s.selectNote);
  const searchFn = useStore((s) => s.search);
  const conflict = useStore((s) => s.conflict);
  const searchQuery = useStore((s) => s.searchQuery);
  const fileListHidden = useStore((s) => s.fileListHidden);
  const setFileListHidden = useStore((s) => s.setFileListHidden);
  const hideMarkdownMarkup = useStore((s) => s.appSettings?.hideMarkdownMarkup ?? false);
  const autoSaveDelay = useStore((s) => s.appSettings?.autoSaveDelay ?? 1000);
  const [viewMode, setViewMode] = useState<ViewMode>('edit');
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>('idle');
  const [uploadMessage, setUploadMessage] = useState<string | undefined>();
  const uploadErrorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insertRef = useRef<((text: string) => void) | null>(null);
  const editorFocusRequest = useStore((s) => s.editorFocusRequest);
  // Track live content for preview in split mode
  const [liveContent, setLiveContent] = useState<string>('');
  const find = useDocumentFind({
    noteId: selectedNote?.id ?? null,
    mode: viewMode,
    body: liveContent,
    filename: selectedNote?.filename,
    globalQuery: searchQuery,
  });

  const { handleChange: autoSaveChange, saveNow, saveStatus } = useAutoSave(
    selectedId,
    selectedNote?.etag ?? null,
    autoSaveDelay,
  );

  // Wrap handleChange to also update liveContent for split preview
  const handleChange = useCallback(
    (content: string) => {
      setLiveContent(content);
      autoSaveChange(content);
    },
    [autoSaveChange],
  );

  // Track the body we've synced to avoid resetting on etag-only updates
  const syncedBodyRef = useRef<string | null>(null);
  const loadedNoteIdRef = useRef<string | null>(null);

  // Sync liveContent only on note switch or external body change (conflict resolution, SSE)
  useEffect(() => {
    if (selectedNote) {
      if (selectedNote.id !== loadedNoteIdRef.current) {
        // Different note selected — always sync
        setLiveContent(selectedNote.body);
        syncedBodyRef.current = selectedNote.body;
        loadedNoteIdRef.current = selectedNote.id;
      } else if (selectedNote.body !== syncedBodyRef.current) {
        // Same note, but body changed externally (conflict resolution, SSE reload)
        setLiveContent(selectedNote.body);
        syncedBodyRef.current = selectedNote.body;
      }
    }
  }, [selectedNote]);

  // Navigate to a wiki-linked note by title or ID
  const handleNavigate = useCallback(
    (target: string) => {
      const lower = target.toLowerCase();
      const found = notes.find(
        (n) =>
          n.id === target ||
          n.title.toLowerCase() === lower ||
          n.filename.toLowerCase().includes(lower),
      );
      if (found) {
        void selectNote(found.id);
      }
    },
    [notes, selectNote],
  );

  // Search by tag from preview
  const handleSearchTag = useCallback(
    (tag: string) => {
      void searchFn(`#${tag}`);
    },
    [searchFn],
  );

  const handleUploadStatus = useCallback((status: UploadStatus, message?: string) => {
    if (uploadErrorTimerRef.current) clearTimeout(uploadErrorTimerRef.current);
    setUploadStatus(status);
    setUploadMessage(message);
    if (status === 'error') {
      uploadErrorTimerRef.current = setTimeout(() => setUploadStatus('idle'), 3000);
    }
  }, []);

  // Completion providers for [[ and # autocomplete
  const completionProviders: CompletionProviders = useMemo(
    () => ({
      getNotes: () =>
        useStore.getState().notes.map((n) => ({ id: n.id, title: n.title, filename: n.filename })),
      getTags: () => {
        const tagSet = new Set<string>();
        for (const n of useStore.getState().notes) {
          for (const t of n.tags) tagSet.add(t);
        }
        return [...tagSet].sort();
      },
      getReferences: () => {
        const state = useStore.getState();
        const refs = new Map<string, { key: string; text: string; raw: string }>();
        for (const ref of state.selectedNote?.references ?? []) {
          refs.set(ref.key.toLowerCase(), ref);
        }
        for (const note of state.notes) {
          for (const ref of note.references) {
            const key = ref.key.toLowerCase();
            if (!refs.has(key)) refs.set(key, ref);
          }
        }
        return [...refs.values()].sort((a, b) => a.key.localeCompare(b.key));
      },
    }),
    [],
  );

  const [lineTarget, setLineTarget] = useState<{ id: string; line: number } | null>(null);
  useEffect(() => {
    if (lineTarget) setLineTarget(null);
  }, [lineTarget]);

  const sourceBody = selectedNote && selectedNote.id !== loadedNoteIdRef.current
    ? selectedNote.body : liveContent;

  // Read live text on navigation only. Edits and background saves must not reset the cursor.
  const jumpToFragment = useEffectEvent(() => {
    const target = noteLocation();
    if (!target?.line || target.id !== selectedNote?.id) return;
    const lines = find.editorRef.current?.state.doc.lines ?? sourceBody.split(/\r\n?|\n/).length;
    if (target.line > lines) return;
    setLineTarget({ id: target.id, line: target.line });
    if (viewMode === 'preview') setViewMode('edit');
  });

  const loadedId = selectedNote?.id;
  useEffect(() => {
    if (!loadedId) return;
    jumpToFragment();
    window.addEventListener('hashchange', jumpToFragment);
    return () => window.removeEventListener('hashchange', jumpToFragment);
  }, [loadedId]);

  // Cmd+M / Ctrl+M — cycle view mode
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'm' && (e.metaKey || e.ctrlKey) && !e.shiftKey) {
        e.preventDefault();
        setViewMode((prev) => {
          if (prev === 'edit') return 'preview';
          if (prev === 'preview') return 'split';
          return 'edit';
        });
      }
    };

    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  if (!selectedId) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flex: 1,
          color: 'var(--text-secondary)',
          fontFamily: 'var(--font-mono)',
          fontSize: '13px',
        }}
      >
        Select a note
      </div>
    );
  }

  if (!selectedNote) {
    return <div style={{ flex: 1 }} />;
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minWidth: 0,
        position: 'relative',
      }}
    >
      <button
        className="mobile-back-btn"
        onClick={fileListHidden ? () => setFileListHidden(false) : deselectNote}
        style={{
          ...(fileListHidden ? { display: 'block' } : {}),
          position: 'absolute',
          top: 6,
          left: 12,
          zIndex: 10,
          fontFamily: 'var(--font-mono)',
          fontSize: '12px',
          padding: '2px 8px',
          border: '1px solid var(--border)',
          borderRadius: '2px',
          background: 'var(--bg-app)',
          color: 'var(--text-secondary)',
          cursor: 'pointer',
        }}
      >
        &#x25C0; List
      </button>
      <ViewModeToggle mode={viewMode} onChange={setViewMode} />
      <button
        className="mobile-find-btn"
        type="button"
        aria-label="Find in note"
        aria-expanded={find.open}
        title="Find in note"
        onClick={find.activate}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m16 16 5 5" />
        </svg>
      </button>
      {viewMode !== 'preview' && <SaveIndicator status={saveStatus} />}
      {viewMode !== 'preview' && (
        <UploadIndicator status={uploadStatus} message={uploadMessage} />
      )}

      <dialog
        key={selectedNote.id}
        ref={find.lineDialogRef}
        className="line-dialog"
        aria-labelledby="line-title"
        onKeyDown={(event) => event.stopPropagation()}
      >
        <form onSubmit={(event) => {
          event.preventDefault();
          find.lineDialogRef.current?.close();
          const input = event.currentTarget.elements.namedItem('line') as HTMLInputElement;
          setLineTarget({ id: selectedNote.id, line: input.valueAsNumber });
          if (viewMode === 'preview') setViewMode('edit');
        }}>
          <label id="line-title" htmlFor="line-number">Go to line</label>
          <input id="line-number" type="number" name="line" min="1" required />
          <button type="button" onClick={() => find.lineDialogRef.current?.close()}>Cancel</button>
          <button type="submit">Go</button>
        </form>
      </dialog>
      {find.open && (
        <div className="document-find-bar" role="search" aria-label="Find in note">
          <input
            ref={find.inputRef}
            type="search"
            aria-label="Find in note"
            placeholder="Find in note"
            value={find.query}
            onChange={(event) => find.setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault();
                find.step(event.shiftKey ? -1 : 1);
              }
            }}
          />
          <span role="status" aria-live="polite" className="document-find-count">
            {find.query ? find.position.count ? `${find.position.index + 1} of ${find.position.count}` : 'No matches' : ''}
          </span>
          <button type="button" aria-label="Previous match" title="Previous match (Shift+Enter)" disabled={!find.position.count} onClick={() => find.step(-1)}>↑</button>
          <button type="button" aria-label="Next match" title="Next match (Enter)" disabled={!find.position.count} onClick={() => find.step(1)}>↓</button>
          <button type="button" aria-label="Close find" title="Close find (Escape)" onClick={find.close}>×</button>
        </div>
      )}
      <div style={{ display: 'flex', flex: 1, minHeight: 0, paddingTop: find.open ? 0 : 28 }}>
        {/* Editor pane */}
        {(viewMode === 'edit' || viewMode === 'split') && (
          <div
            onPointerDown={() => find.focusPane('edit')}
            onFocusCapture={() => find.focusPane('edit')}
            style={{
              flex: 1,
              display: 'flex',
              minWidth: 0,
              borderRight: viewMode === 'split' ? '1px solid var(--border)' : undefined,
            }}
          >
            <CodeMirrorEditor
              editorViewRef={find.editorRef}
              targetLine={lineTarget?.id === selectedNote.id ? lineTarget.line : undefined}
              key={selectedNote.id}
              doc={sourceBody}
              onUpdate={handleChange}
              saveNow={saveNow}
              onNavigate={handleNavigate}
              onSearchTag={handleSearchTag}
              completionProviders={completionProviders}
              onUploadStatus={handleUploadStatus}
              insertRef={insertRef}
              focusRequest={editorFocusRequest}
              searchQuery={find.highlightQuery}
              hideMarkdownMarkup={hideMarkdownMarkup}
            />
          </div>
        )}

        {/* Preview pane */}
        {(viewMode === 'preview' || viewMode === 'split') && (
          <div
            onPointerDown={() => find.focusPane('preview')}
            onFocusCapture={() => find.focusPane('preview')}
            style={{ flex: 1, display: 'flex', minWidth: 0, overflow: 'auto' }}
          >
            <Preview
              previewRef={find.previewRef}
              body={sourceBody}
              filename={selectedNote?.filename}
              onNavigate={handleNavigate}
              onSearchTag={handleSearchTag}
              searchQuery={find.highlightQuery}
            />
          </div>
        )}
      </div>
      <BacklinksPanel selectedId={selectedId} />
      {conflict && <ConflictDialog />}
    </div>
  );
}
