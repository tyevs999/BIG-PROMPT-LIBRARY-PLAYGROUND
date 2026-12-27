import { useMemo, useRef, useState } from 'react';
import {
  Download,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { CATEGORIES } from '../data/index.ts';
import { ADMIN_GUIDE_MD, USER_MANUAL_MD } from '../data/docs.ts';
import { downloadTextFile } from '../lib/download.ts';
import type {
  InputProfile,
  LibrarySnapshot,
  PromptItem,
  PromptTestRecord,
  WorkflowPack,
} from '../types.ts';
import type { ApiHealthState } from '../store/useLibraryStore.ts';
import { MarkdownView } from './MarkdownView.tsx';

interface AdminDocsViewProps {
  prompts: PromptItem[];
  tests: PromptTestRecord[];
  profiles: InputProfile[];
  workflowPacks: WorkflowPack[];
  defaultProfileId: string | null;
  apiHealth: ApiHealthState;
  onRefreshHealth: () => void;
  onSaveProfile: (profile: Omit<InputProfile, 'id' | 'updatedAt'>, existingId?: string) => void;
  onDeleteProfile: (id: string) => void;
  onSetDefaultProfile: (id: string | null) => void;
  onSaveWorkflowPack: (pack: Omit<WorkflowPack, 'id'>, existingId?: string) => void;
  onDeleteWorkflowPack: (id: string) => void;
  onExportSnapshot: () => LibrarySnapshot;
  onImportSnapshot: (rawJson: string) => { ok: boolean; message: string };
  onResetLibrary: () => void;
  onNotify: (kind: 'info' | 'success' | 'warning' | 'error', title: string, message?: string) => void;
}

type AdminTab = 'overview' | 'profiles' | 'user-manual' | 'admin-guide';

export function AdminDocsView({
  prompts,
  tests,
  profiles,
  workflowPacks,
  defaultProfileId,
  apiHealth,
  onRefreshHealth,
  onSaveProfile,
  onDeleteProfile,
  onSetDefaultProfile,
  onSaveWorkflowPack,
  onDeleteWorkflowPack,
  onExportSnapshot,
  onImportSnapshot,
  onResetLibrary,
  onNotify,
}: AdminDocsViewProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Profile form state
  const [profName, setProfName] = useState('');
  const [profDesc, setProfDesc] = useState('');
  const [profJson, setProfJson] = useState('{\n  "audience": "Engineering leadership",\n  "tone": "Direct"\n}');

  // Workflow pack form state
  const [packName, setPackName] = useState('');
  const [packDesc, setPackDesc] = useState('');
  const [packPromptIds, setPackPromptIds] = useState<string[]>([]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of prompts) map.set(p.categoryId, (map.get(p.categoryId) || 0) + 1);
    return CATEGORIES.map((c) => ({ ...c, count: map.get(c.id) || 0 }));
  }, [prompts]);

  const maxCatCount = Math.max(1, ...categoryCounts.map((c) => c.count));
  const passCount = tests.filter((t) => t.status === 'pass').length;
  const failCount = tests.filter((t) => t.status === 'fail').length;
  const totalVersions = useMemo(
    () => prompts.reduce((acc, p) => acc + p.versions.length, 0),
    [prompts]
  );

  function handleExport() {
    const snap = onExportSnapshot();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `promptarchitect-backup-${stamp}.json`,
      JSON.stringify(snap, null, 2),
      'application/json'
    );
    onNotify('success', 'Backup exported');
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = onImportSnapshot(String(reader.result || ''));
      onNotify(result.ok ? 'success' : 'error', result.ok ? 'Import complete' : 'Import failed', result.message);
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function addProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profName.trim()) return;
    try {
      const parsed = JSON.parse(profJson);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        onNotify('error', 'Profile defaults must be a JSON object');
        return;
      }
      onSaveProfile({ name: profName.trim(), description: profDesc.trim(), values: parsed });
      setProfName('');
      setProfDesc('');
      onNotify('success', 'Saved input profile');
    } catch {
      onNotify('error', 'Invalid JSON in profile defaults');
    }
  }

  function addPack(e: React.FormEvent) {
    e.preventDefault();
    if (!packName.trim() || packPromptIds.length === 0) {
      onNotify('warning', 'Enter a pack name and pick at least one prompt');
      return;
    }
    onSaveWorkflowPack({
      name: packName.trim(),
      description: packDesc.trim(),
      categoryId: null,
      promptIds: packPromptIds,
    });
    setPackName('');
    setPackDesc('');
    setPackPromptIds([]);
    onNotify('success', 'Created workflow pack');
  }

  return (
    <div className="space-y-6 animate-view-in max-w-5xl">
      <div className="pb-4 border-b border-[var(--border-hairline)] space-y-3">
        <div className="space-y-1">
          <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
            Admin & Documentation
          </h1>
          <p className="text-[14px] text-[var(--text-secondary)]">
            Inspect library health, check live API readiness, manage reusable profiles and workflow packs, back up workspace data, and read full guides.
          </p>
        </div>

        <div className="flex flex-wrap gap-5 -mb-4">
          {(
            [
              ['overview', 'Overview & Backup'],
              ['profiles', 'Profiles & Packs'],
              ['user-manual', 'User Manual'],
              ['admin-guide', 'Admin Guide'],
            ] as Array<[AdminTab, string]>
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`pb-3 text-[13.5px] font-medium border-b-2 transition-colors whitespace-nowrap ${
                tab === k
                  ? 'border-[var(--accent)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          {/* Health metrics */}
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-6 pb-5 border-b border-[var(--border-hairline)]">
            <div>
              <dt className="text-[11.5px] uppercase tracking-wider text-[var(--text-muted)]">Total prompts</dt>
              <dd className="text-[26px] font-semibold text-[var(--text-primary)] tabular-nums mt-0.5">
                {prompts.length}
              </dd>
            </div>
            <div>
              <dt className="text-[11.5px] uppercase tracking-wider text-[var(--text-muted)]">Saved versions</dt>
              <dd className="text-[26px] font-semibold text-[var(--text-primary)] tabular-nums mt-0.5">
                {totalVersions}
              </dd>
            </div>
            <div>
              <dt className="text-[11.5px] uppercase tracking-wider text-[var(--text-muted)]">Tests passed</dt>
              <dd className="text-[26px] font-semibold text-[var(--success)] tabular-nums mt-0.5">
                {passCount}
              </dd>
            </div>
            <div>
              <dt className="text-[11.5px] uppercase tracking-wider text-[var(--text-muted)]">Tests failed</dt>
              <dd className="text-[26px] font-semibold text-[var(--danger)] tabular-nums mt-0.5">
                {failCount}
              </dd>
            </div>
          </dl>

          {/* API readiness check */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[14.5px] font-semibold text-[var(--text-primary)]">
                Live testing service
              </div>
              <p className="text-[13px] text-[var(--text-secondary)]">
                {!apiHealth.checked
                  ? 'Checking server readiness…'
                  : apiHealth.apiReady
                    ? 'Server-side Gemini API execution is configured and ready for live tests, A/B comparisons, and batch smoke runs.'
                    : 'Server-side API key is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to enable live execution.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onRefreshHealth}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Re-check
            </button>
          </div>

          {/* Category distribution bars */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-3.5">
            <h2 className="text-[14.5px] font-semibold text-[var(--text-primary)]">
              Prompts by category
            </h2>
            <div className="space-y-2.5">
              {categoryCounts.map((c) => {
                const pct = Math.round((c.count / maxCatCount) * 100);
                return (
                  <div key={c.id} className="grid grid-cols-12 items-center gap-3 text-[13px]">
                    <span className="col-span-5 sm:col-span-4 truncate text-[var(--text-secondary)]">
                      {c.name}
                    </span>
                    <div className="col-span-6 sm:col-span-7 h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent)]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="col-span-1 text-right font-mono text-[12px] text-[var(--text-primary)] tabular-nums">
                      {c.count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Backup & reset */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-[14.5px] font-semibold text-[var(--text-primary)]">Data & Backup</h2>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Your prompts, versions, test runs, favorites, profiles, and workflow packs are saved locally in your browser. Export a snapshot regularly to keep a portable backup.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-medium"
              >
                <Download className="w-4 h-4" />
                Export JSON backup
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <Upload className="w-4 h-4" />
                Import backup
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                className="hidden"
              />

              {confirmReset ? (
                <div className="flex items-center gap-2 ml-auto">
                  <span className="text-[12.5px] text-[var(--danger)]">Reset all local data?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetLibrary();
                      setConfirmReset(false);
                      onNotify('info', 'Reset to seeded 120-prompt library');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[var(--danger)] text-white text-[12.5px] font-medium"
                  >
                    Confirm reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] text-[12.5px] text-[var(--text-secondary)]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-hairline)] text-[13px] font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset to seeded library
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'profiles' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Input Profiles */}
          <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Input profiles ({profiles.length})
            </h2>
            <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
              {profiles.map((p) => {
                const isDefault = p.id === defaultProfileId;
                return (
                  <div key={p.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-medium text-[var(--text-primary)]">
                        {p.name}
                        {isDefault && (
                          <span className="ml-2 text-[11.5px] font-normal text-[var(--accent-text)]">
                            Default
                          </span>
                        )}
                      </div>
                      <p className="text-[12.5px] text-[var(--text-muted)] mt-0.5">
                        {p.description || `${Object.keys(p.values).length} preset keys`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSetDefaultProfile(isDefault ? null : p.id)}
                        className="px-2 py-1 rounded border border-[var(--border-hairline)] text-[11.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        {isDefault ? 'Unset' : 'Set default'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteProfile(p.id);
                          onNotify('info', 'Profile deleted');
                        }}
                        aria-label={`Delete ${p.name}`}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={addProfile} className="space-y-2.5 pt-2">
              <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">Add profile</div>
              <input
                type="text"
                value={profName}
                onChange={(e) => setProfName(e.target.value)}
                placeholder="Profile name (e.g. Executive Brief)"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)]"
              />
              <input
                type="text"
                value={profDesc}
                onChange={(e) => setProfDesc(e.target.value)}
                placeholder="Short description"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)]"
              />
              <textarea
                rows={4}
                value={profJson}
                onChange={(e) => setProfJson(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] font-mono text-[12px] text-[var(--text-primary)]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent)] text-white text-[13px] font-medium"
              >
                <Plus className="w-4 h-4" />
                Save profile
              </button>
            </form>
          </section>

          {/* Workflow Packs */}
          <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Workflow packs ({workflowPacks.length})
            </h2>
            <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
              {workflowPacks.map((w) => (
                <div key={w.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium text-[var(--text-primary)]">
                      {w.name}
                    </div>
                    <p className="text-[12.5px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                      {w.promptIds.length} prompts{w.description ? ` · ${w.description}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteWorkflowPack(w.id);
                      onNotify('info', 'Workflow pack deleted');
                    }}
                    aria-label={`Delete ${w.name}`}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--danger)] shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={addPack} className="space-y-2.5 pt-2">
              <div className="text-[12.5px] font-semibold text-[var(--text-primary)]">Create pack</div>
              <input
                type="text"
                value={packName}
                onChange={(e) => setPackName(e.target.value)}
                placeholder="Pack name (e.g. Quarterly Planning)"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)]"
              />
              <input
                type="text"
                value={packDesc}
                onChange={(e) => setPackDesc(e.target.value)}
                placeholder="Short description"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)]"
              />
              <div className="max-h-44 overflow-y-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2 space-y-1">
                {prompts.slice(0, 40).map((p) => {
                  const checked = packPromptIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-[var(--bg-subtle)] text-[12.5px] text-[var(--text-secondary)] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setPackPromptIds((prev) =>
                            checked ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                          )
                        }
                      />
                      <span className="truncate">{p.title}</span>
                    </label>
                  );
                })}
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent)] text-white text-[13px] font-medium"
              >
                <Plus className="w-4 h-4" />
                Create workflow pack
              </button>
            </form>
          </section>
        </div>
      )}

      {tab === 'user-manual' && (
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => downloadTextFile('promptarchitect-user-manual.md', USER_MANUAL_MD, 'text/markdown')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <Download className="w-3.5 h-3.5" />
              Download .md
            </button>
          </div>
          <MarkdownView content={USER_MANUAL_MD} />
        </div>
      )}

      {tab === 'admin-guide' && (
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => downloadTextFile('promptarchitect-admin-guide.md', ADMIN_GUIDE_MD, 'text/markdown')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <Download className="w-3.5 h-3.5" />
              Download .md
            </button>
          </div>
          <MarkdownView content={ADMIN_GUIDE_MD} />
        </div>
      )}
    </div>
  );
}
