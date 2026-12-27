import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Blocks,
  BookOpen,
  Download,
  FlaskConical,
  Library,
  Menu,
  Moon,
  Plus,
  Search,
  Settings2,
  Sun,
  Wand2,
  Workflow,
  X,
} from 'lucide-react';
import { AdminDocsView } from './components/AdminDocsView.tsx';
import { LearnView } from './components/LearnView.tsx';
import { LibraryView } from './components/LibraryView.tsx';
import { PlaygroundView } from './components/PlaygroundView.tsx';
import { PromptDrawer } from './components/PromptDrawer.tsx';
import { PromptEditorModal } from './components/PromptEditorModal.tsx';
import { QuickPalette } from './components/QuickPalette.tsx';
import { StacksView } from './components/StacksView.tsx';
import { WizardView } from './components/WizardView.tsx';
import { WorkflowsView } from './components/WorkflowsView.tsx';
import { downloadTextFile } from './lib/download.ts';
import { useLibraryStore } from './store/useLibraryStore.ts';
import type { AppView, PromptItem, ToastItem, VariableValue } from './types.ts';

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error.' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)] p-6">
          <div className="max-w-md w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-3">
            <h1 className="text-lg font-semibold">Something went wrong</h1>
            <p className="text-[13.5px] text-[var(--text-secondary)]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-[13px] font-medium"
            >
              Reload workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const PRIMARY_NAV: Array<{ id: AppView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'library', label: 'Library', icon: Library },
  { id: 'workflows', label: 'Workflows', icon: Workflow },
  { id: 'playground', label: 'Playground', icon: FlaskConical },
  { id: 'wizard', label: 'Master Builder', icon: Wand2 },
];

const SECONDARY_NAV: Array<{ id: AppView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'learn', label: 'Learn', icon: BookOpen },
  { id: 'stacks', label: 'Stacks & Docker', icon: Blocks },
  { id: 'admin', label: 'Admin & Backup', icon: Settings2 },
];

const ALL_NAV = [...PRIMARY_NAV, ...SECONDARY_NAV];

function WorkspaceShell() {
  const store = useLibraryStore();
  const [view, setView] = useState<AppView>('library');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [activeWorkflowPackId, setActiveWorkflowPackId] = useState<string | null>(null);
  const [selectedPromptId, setSelectedPromptId] = useState<string | null>(null);
  const [editorState, setEditorState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    prompt: PromptItem | null;
  }>({ open: false, mode: 'create', prompt: null });
  const [playgroundSeed, setPlaygroundSeed] = useState<{
    prompt: PromptItem;
    values: Record<string, VariableValue>;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const notify = useCallback(
    (kind: ToastItem['kind'], title: string, message?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, kind, title, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const openPrompt = useCallback(
    (promptId: string) => {
      setSelectedPromptId(promptId);
      store.markPromptOpened(promptId);
    },
    [store.markPromptOpened]
  );

  const selectedPrompt = useMemo(
    () => (selectedPromptId ? store.prompts.find((p) => p.id === selectedPromptId) || null : null),
    [store.prompts, selectedPromptId]
  );

  // Global keyboard shortcuts: Cmd/Ctrl+K quick palette, "/" search, "Esc" close overlays
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }
      if (e.key === 'Escape') {
        if (paletteOpen) {
          setPaletteOpen(false);
        } else if (editorState.open) {
          setEditorState({ open: false, mode: 'create', prompt: null });
        } else if (selectedPromptId) {
          setSelectedPromptId(null);
        } else if (mobileNavOpen) {
          setMobileNavOpen(false);
        }
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (
        e.key === '/' &&
        tag !== 'input' &&
        tag !== 'textarea' &&
        tag !== 'select' &&
        !editorState.open &&
        !paletteOpen
      ) {
        e.preventDefault();
        setView('library');
        setTimeout(() => searchInputRef.current?.focus(), 0);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen, editorState.open, selectedPromptId, mobileNavOpen]);

  const activeNav = ALL_NAV.find((n) => n.id === view) || PRIMARY_NAV[0];

  function quickBackupDownload() {
    const snap = store.exportSnapshot();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `promptarchitect-backup-${stamp}.json`,
      JSON.stringify(snap, null, 2),
      'application/json'
    );
    notify('success', 'Backup downloaded', 'Keep this JSON file safe to restore anytime.');
  }

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[var(--bg-surface)] border-r border-[var(--border-hairline)]">
      <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--border-hairline)]">
        <button
          type="button"
          onClick={() => {
            setView('library');
            setMobileNavOpen(false);
          }}
          className="flex items-center gap-2.5 text-left"
        >
          <span className="w-7 h-7 rounded-lg bg-[var(--accent)] text-white flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M5 7h14M5 12h9M5 17h12" strokeLinecap="round" />
            </svg>
          </span>
          <span className="font-display font-bold text-[15px] tracking-tight text-[var(--text-primary)]">
            PromptArchitect
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close menu"
          className="lg:hidden p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 p-3 flex flex-col justify-between overflow-y-auto gap-4">
        <div className="space-y-1">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = item.id === view;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setView(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="pt-3 border-t border-[var(--border-hairline)] space-y-1">
          <div className="px-3 pb-1 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Tools &amp; Docs
          </div>
          {SECONDARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = item.id === view;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setView(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <div className="p-3.5 border-t border-[var(--border-hairline)] space-y-2 text-[12px] text-[var(--text-muted)]">
        {store.backupNudge && (
          <div className="rounded-lg border border-[var(--warning)]/40 bg-[var(--warning-soft)] px-2.5 py-2 text-[11.5px] text-[var(--warning)] leading-snug tabular-nums">
            {store.changesSinceBackup} unsaved change{store.changesSinceBackup === 1 ? '' : 's'} since your last backup.
          </div>
        )}
        <div className="flex items-center justify-between gap-2 tabular-nums">
          <span>Saved in browser</span>
          <span className="font-mono text-[11px] text-[var(--text-secondary)]">
            {store.storageKb} KB
          </span>
        </div>
        <button
          type="button"
          onClick={quickBackupDownload}
          className={`w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors ${
            store.backupNudge
              ? 'border-[var(--warning)]/50 bg-[var(--warning-soft)] text-[var(--warning)] hover:opacity-90'
              : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
          }`}
        >
          <Download className="w-3.5 h-3.5" />
          {store.backupNudge ? 'Back up now' : 'Export backup'}
        </button>
        {store.lastBackupAt && !store.backupNudge && (
          <div className="text-[11px] text-[var(--text-muted)] text-center tabular-nums">
            Backed up {new Date(store.lastBackupAt).toLocaleDateString()}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/45">
          <div className="w-64 h-full animate-drawer-in">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close navigation backdrop"
            className="flex-1"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/92 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-1.5 rounded-md border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-[13px] text-[var(--text-muted)] truncate">
              <span className="hidden sm:inline">Workspace / </span>
              <span className="text-[var(--text-primary)] font-medium">{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[12.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Quick jump</span>
              <kbd className="hidden sm:inline font-mono text-[10.5px] text-[var(--text-muted)] ml-1">
                ⌘K
              </kbd>
            </button>
            <button
              type="button"
              onClick={store.toggleTheme}
              aria-label={store.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
            >
              {store.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setEditorState({ open: true, mode: 'create', prompt: null })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-medium whitespace-nowrap transition-colors"
            >
              <Plus className="w-4 h-4" />
              New prompt
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {view === 'library' && (
            <LibraryView
              prompts={store.prompts}
              favoriteSet={store.favoriteSet}
              recentPromptIds={store.recentPromptIds}
              latestTestByPrompt={store.latestTestByPrompt}
              folders={store.folders}
              folderAssignments={store.folderAssignments}
              suiteRuns={store.suiteRuns}
              workflowPacks={store.workflowPacks}
              searchInputRef={searchInputRef}
              onSelectPrompt={(p) => openPrompt(p.id)}
              onToggleFavorite={store.toggleFavorite}
              onCreateFolder={(name) => store.createFolder(name)}
              onDeleteFolder={store.deleteFolder}
              onOpenWorkflow={(packId) => {
                setActiveWorkflowPackId(packId);
                setView('workflows');
              }}
              onRecordTest={store.recordTest}
              onNotify={notify}
            />
          )}

          {view === 'workflows' && (
            <WorkflowsView
              workflowPacks={store.workflowPacks}
              prompts={store.prompts}
              apiHealth={store.apiHealth}
              initialPackId={activeWorkflowPackId}
              onNotify={notify}
            />
          )}

          {view === 'playground' && (
            <PlaygroundView
              prompts={store.prompts}
              runs={store.playgroundRuns}
              apiHealth={store.apiHealth}
              seedPrompt={playgroundSeed}
              onConsumeSeed={() => setPlaygroundSeed(null)}
              onAddRun={store.addPlaygroundRun}
              onClearRuns={store.clearPlaygroundRuns}
              onCreatePrompt={(input) => store.createPrompt(input)}
              onUpdatePrompt={(id, input) => store.updatePrompt(id, input)}
              onNotify={notify}
            />
          )}

          {view === 'wizard' && (
            <WizardView
              prompts={store.prompts}
              masterPrompts={store.masterPrompts}
              onSaveMaster={store.saveMasterPrompt}
              onRestoreMasterVersion={store.restoreMasterVersion}
              onDeleteMaster={store.deleteMasterPrompt}
              onNotify={notify}
            />
          )}

          {view === 'learn' && <LearnView />}

          {view === 'stacks' && <StacksView prompts={store.prompts} onNotify={notify} />}

          {view === 'admin' && (
            <AdminDocsView
              prompts={store.prompts}
              tests={store.tests}
              profiles={store.profiles}
              workflowPacks={store.workflowPacks}
              defaultProfileId={store.defaultProfileId}
              apiHealth={store.apiHealth}
              onRefreshHealth={() => void store.checkApiHealth()}
              onSaveProfile={store.saveProfile}
              onDeleteProfile={store.deleteProfile}
              onSetDefaultProfile={store.setDefaultProfileId}
              onSaveWorkflowPack={store.saveWorkflowPack}
              onDeleteWorkflowPack={store.deleteWorkflowPack}
              onExportSnapshot={store.exportSnapshot}
              onImportSnapshot={store.importSnapshot}
              onResetLibrary={store.resetLibrary}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Cmd/Ctrl+K Quick Jump palette */}
      <QuickPalette
        open={paletteOpen}
        prompts={store.prompts}
        favoriteSet={store.favoriteSet}
        recentIds={store.recentPromptIds}
        onClose={() => setPaletteOpen(false)}
        onSelectPrompt={(p) => openPrompt(p.id)}
        onNotify={notify}
      />

      {/* Prompt intake / send / version drawer */}
      <PromptDrawer
        prompt={selectedPrompt}
        isFavorite={selectedPrompt ? store.favoriteSet.has(selectedPrompt.id) : false}
        profiles={store.profiles}
        folders={store.folders}
        assignedFolderIds={selectedPrompt ? store.folderAssignments[selectedPrompt.id] || [] : []}
        presets={selectedPrompt ? store.variablePresets[selectedPrompt.id] || [] : []}
        fixtures={selectedPrompt ? store.testFixtures[selectedPrompt.id] || [] : []}
        suiteRuns={store.suiteRuns}
        defaultProfileId={store.defaultProfileId}
        defaultPlatform={store.defaultPlatform}
        tests={store.tests}
        checks={selectedPrompt ? store.promptChecks[selectedPrompt.id] || [] : []}
        apiHealth={store.apiHealth}
        onClose={() => setSelectedPromptId(null)}
        onToggleFavorite={store.toggleFavorite}
        onToggleFolder={store.togglePromptInFolder}
        onSavePreset={store.saveVariablePreset}
        onDeletePreset={store.deleteVariablePreset}
        onSaveFixture={store.saveTestFixture}
        onDeleteFixture={store.deleteTestFixture}
        onRecordSuiteRun={store.recordSuiteRun}
        onEdit={(p) => setEditorState({ open: true, mode: 'edit', prompt: p })}
        onDuplicate={(id) => {
          const dup = store.duplicatePrompt(id);
          if (dup) openPrompt(dup.id);
        }}
        onDelete={store.deletePrompt}
        onRestoreVersion={store.restorePromptVersion}
        onOpenPlayground={(p, vals) => {
          setPlaygroundSeed({ prompt: p, values: vals });
          setSelectedPromptId(null);
          setView('playground');
        }}
        onSaveChecks={store.savePromptChecks}
        onRecordTest={store.recordTest}
        onRateTest={store.rateTest}
        onChangeDefaultPlatform={store.setDefaultPlatform}
        onNotify={notify}
      />

      {/* Create / Edit Version modal */}
      <PromptEditorModal
        open={editorState.open}
        mode={editorState.mode}
        initialPrompt={editorState.prompt}
        onClose={() => setEditorState({ open: false, mode: 'create', prompt: null })}
        onCreate={(input) => {
          const created = store.createPrompt(input);
          openPrompt(created.id);
          notify('success', 'Prompt created', created.title);
        }}
        onUpdate={(promptId, input) => {
          const updated = store.updatePrompt(promptId, input);
          if (updated) {
            notify('success', `Saved v${updated.version}`, updated.title);
          }
        }}
      />

      {/* Toast stack */}
      <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto animate-toast-in rounded-lg border px-3.5 py-2.5 shadow-lg text-[13px] bg-[var(--bg-surface)] ${
              t.kind === 'error'
                ? 'border-[var(--danger)]/40 text-[var(--danger)]'
                : t.kind === 'warning'
                  ? 'border-[var(--warning)]/40 text-[var(--warning)]'
                  : t.kind === 'success'
                    ? 'border-[var(--success)]/40 text-[var(--success)]'
                    : 'border-[var(--border-hairline)] text-[var(--text-primary)]'
            }`}
          >
            <div className="font-medium text-[var(--text-primary)]">{t.title}</div>
            {t.message && (
              <div className="text-[12px] text-[var(--text-secondary)] mt-0.5">{t.message}</div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceShell />
    </ErrorBoundary>
  );
}
