import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  Folder,
  FolderPlus,
  LayoutGrid,
  List,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { CATEGORIES } from '../data/index.ts';
import { getTestBadgeLabel } from '../lib/checks.ts';
import { buildSampleValues, renderPrompt } from '../lib/render.ts';
import type {
  Complexity,
  PromptFolder,
  PromptItem,
  PromptTestRecord,
  SuiteRunRecord,
  WorkflowPack,
} from '../types.ts';

interface LibraryViewProps {
  prompts: PromptItem[];
  favoriteSet: Set<string>;
  recentPromptIds: string[];
  latestTestByPrompt: Map<string, PromptTestRecord>;
  folders: PromptFolder[];
  folderAssignments: Record<string, string[]>;
  suiteRuns: SuiteRunRecord[];
  workflowPacks: WorkflowPack[];
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onSelectPrompt: (prompt: PromptItem) => void;
  onToggleFavorite: (id: string) => void;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onOpenWorkflow: (packId: string) => void;
  onRecordTest: (record: Omit<PromptTestRecord, 'id'>) => void;
  onNotify: (kind: 'info' | 'success' | 'warning' | 'error', title: string, message?: string) => void;
}

type ScopeFilter = 'all' | 'favorites' | 'custom' | 'tested';
type SortOption = 'category' | 'title' | 'updated' | 'version' | 'complexity';

const COMPLEXITY_RANK: Record<Complexity, number> = {
  beginner: 1,
  intermediate: 2,
  advanced: 3,
};

export function LibraryView({
  prompts,
  favoriteSet,
  recentPromptIds,
  latestTestByPrompt,
  folders,
  folderAssignments,
  suiteRuns,
  workflowPacks,
  searchInputRef,
  onSelectPrompt,
  onToggleFavorite,
  onCreateFolder,
  onDeleteFolder,
  onOpenWorkflow,
  onRecordTest,
  onNotify,
}: LibraryViewProps) {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<ScopeFilter>('all');
  const [categoryId, setCategoryId] = useState<string>('all');
  const [complexity, setComplexity] = useState<string>('all');
  const [activePackId, setActivePackId] = useState<string | null>(null);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('category');
  const [layout, setLayout] = useState<'table' | 'grid'>('table');
  const [pageSize, setPageSize] = useState<number>(18);
  const [page, setPage] = useState<number>(1);
  const [batchRunning, setBatchRunning] = useState(false);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of CATEGORIES) map.set(c.id, c.name);
    return map;
  }, []);

  const folderCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of folders) map.set(f.id, 0);
    for (const p of prompts) {
      const assigned = folderAssignments[p.id];
      if (!assigned) continue;
      for (const fid of assigned) {
        if (map.has(fid)) map.set(fid, (map.get(fid) || 0) + 1);
      }
    }
    return map;
  }, [folders, prompts, folderAssignments]);

  const latestSuiteByPrompt = useMemo(() => {
    const map = new Map<string, SuiteRunRecord>();
    for (const run of suiteRuns) {
      if (!map.has(run.promptId)) {
        map.set(run.promptId, run);
      }
    }
    return map;
  }, [suiteRuns]);

  const activePack = useMemo(
    () => workflowPacks.find((w) => w.id === activePackId) || null,
    [workflowPacks, activePackId]
  );

  const activeFolder = useMemo(
    () => folders.find((f) => f.id === activeFolderId) || null,
    [folders, activeFolderId]
  );

  const pinnedItems = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ item: PromptItem; kind: 'Recent' | 'Saved' }> = [];
    for (const id of recentPromptIds.slice(0, 3)) {
      const p = prompts.find((x) => x.id === id);
      if (p && !seen.has(p.id)) {
        seen.add(p.id);
        list.push({ item: p, kind: 'Recent' });
      }
    }
    for (const p of prompts) {
      if (favoriteSet.has(p.id) && !seen.has(p.id)) {
        seen.add(p.id);
        list.push({ item: p, kind: 'Saved' });
      }
      if (list.length >= 6) break;
    }
    return list;
  }, [prompts, recentPromptIds, favoriteSet]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let items = prompts.filter((p) => {
      if (scope === 'favorites' && !favoriteSet.has(p.id)) return false;
      if (scope === 'custom' && !p.isCustom) return false;
      if (scope === 'tested' && !latestTestByPrompt.has(p.id) && !latestSuiteByPrompt.has(p.id)) return false;
      if (categoryId !== 'all' && p.categoryId !== categoryId) return false;
      if (complexity !== 'all' && p.complexity !== complexity) return false;
      if (activePack && !activePack.promptIds.includes(p.id)) return false;
      if (activeFolderId && !(folderAssignments[p.id] || []).includes(activeFolderId)) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.useCase.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q)) ||
        (categoryNameMap.get(p.categoryId) || '').toLowerCase().includes(q)
      );
    });

    if (activePack) {
      const order = new Map(activePack.promptIds.map((id, i) => [id, i]));
      items = [...items].sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
    } else if (sortBy === 'title') {
      items = [...items].sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortBy === 'updated') {
      items = [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } else if (sortBy === 'version') {
      items = [...items].sort((a, b) => b.version - a.version || a.title.localeCompare(b.title));
    } else if (sortBy === 'complexity') {
      items = [...items].sort((a, b) => COMPLEXITY_RANK[a.complexity] - COMPLEXITY_RANK[b.complexity]);
    } else {
      const catOrder = new Map(CATEGORIES.map((c) => [c.id, c.sortOrder]));
      items = [...items].sort(
        (a, b) =>
          (catOrder.get(a.categoryId) ?? 99) - (catOrder.get(b.categoryId) ?? 99) ||
          a.title.localeCompare(b.title)
      );
    }
    return items;
  }, [prompts, query, scope, categoryId, complexity, activePack, activeFolderId, folderAssignments, sortBy, favoriteSet, latestTestByPrompt, latestSuiteByPrompt, categoryNameMap]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const testedCount = useMemo(() => {
    const ids = new Set<string>([...latestTestByPrompt.keys(), ...latestSuiteByPrompt.keys()]);
    return ids.size;
  }, [latestTestByPrompt, latestSuiteByPrompt]);
  const customCount = useMemo(() => prompts.filter((p) => p.isCustom).length, [prompts]);

  function resetFilters() {
    setQuery('');
    setScope('all');
    setCategoryId('all');
    setComplexity('all');
    setActivePackId(null);
    setActiveFolderId(null);
    setPage(1);
  }

  async function runBatchSmokeTest() {
    const batch = pageItems.slice(0, 5);
    if (batch.length === 0) return;
    setBatchRunning(true);
    onNotify('info', `Running smoke test on ${batch.length} prompt${batch.length === 1 ? '' : 's'}…`);
    try {
      const payloadItems = batch.map((p) => {
        const samples = buildSampleValues(p.variables);
        const r = renderPrompt(p.body, p.systemPrompt, p.variables, samples);
        return { id: p.id, prompt: r.rendered, systemPrompt: r.renderedSystem };
      });
      const res = await fetch('/api/test/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'gemini-3.5-flash-lite', items: payloadItems }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify('error', 'Batch test failed', data?.error?.message || 'Unable to execute batch test.');
        return;
      }
      const results = Array.isArray(data.results) ? data.results : [];
      let passed = 0;
      for (const r of results) {
        const target = batch.find((p) => p.id === r.id);
        if (!target) continue;
        if (r.status === 'pass') passed++;
        onRecordTest({
          promptId: target.id,
          version: target.version,
          model: r.model || 'gemini-3.5-flash-lite',
          thinkingLevel: r.thinkingLevel || 'minimal',
          status: r.status === 'pass' ? 'pass' : 'fail',
          latencyMs: r.latencyMs || 0,
          inputTokens: r.inputTokens || 0,
          outputTokens: r.outputTokens || 0,
          estimatedCostUsd: r.estimatedCostUsd || 0,
          outputText: r.outputText || '',
          renderedPrompt: '',
          error: r.error,
          testedAt: r.testedAt || new Date().toISOString(),
        });
      }
      onNotify(
        passed === results.length ? 'success' : 'warning',
        `Batch smoke test finished: ${passed}/${results.length} passed`
      );
    } catch {
      onNotify('error', 'Batch test error', 'Could not reach the test endpoint.');
    } finally {
      setBatchRunning(false);
    }
  }

  const hasFilters = Boolean(query || scope !== 'all' || categoryId !== 'all' || complexity !== 'all' || activePackId || activeFolderId);

  return (
    <div className="space-y-6 animate-view-in">
      {/* Compact studio header + unboxed tabular metrics */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[var(--border-hairline)]">
        <div className="space-y-1 max-w-xl">
          <h1 className="text-[24px] sm:text-[26px] font-bold tracking-tight text-[var(--text-primary)] leading-tight">
            Prompt Library
          </h1>
          <p className="text-[14px] text-[var(--text-secondary)]">
            Structured, version-controlled templates ready to fill, compare, and test against live models.
          </p>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-8 gap-y-3 lg:text-right">
          <div>
            <dt className="text-[11.5px] uppercase tracking-wider text-[var(--text-muted)]">Templates</dt>
            <dd className="text-[22px] font-semibold text-[var(--text-primary)] tabular-nums leading-tight mt-0.5">
              {prompts.length}
            </dd>
          </div>
          <div>
            <dt className="text-[11.5px] uppercase tracking-wider text-[var(--text-muted)]">Categories</dt>
            <dd className="text-[22px] font-semibold text-[var(--text-primary)] tabular-nums leading-tight mt-0.5">
              {CATEGORIES.length}
            </dd>
          </div>
          <div>
            <dt className="text-[11.5px] uppercase tracking-wider text-[var(--text-muted)]">Tested</dt>
            <dd className="text-[22px] font-semibold text-[var(--text-primary)] tabular-nums leading-tight mt-0.5">
              {testedCount}
            </dd>
          </div>
          <div>
            <dt className="text-[11.5px] uppercase tracking-wider text-[var(--text-muted)]">Custom</dt>
            <dd className="text-[22px] font-semibold text-[var(--text-primary)] tabular-nums leading-tight mt-0.5">
              {customCount}
            </dd>
          </div>
        </dl>
      </div>

      {/* Your favorites & recent quick shelf */}
      {!query && scope === 'all' && categoryId === 'all' && !activePackId && pinnedItems.length > 0 && (
        <div className="space-y-2">
          <div className="text-[12px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Jump back in · Favorites &amp; recent
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {pinnedItems.map(({ item, kind }) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectPrompt(item)}
                className="text-left px-3.5 py-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]/50 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                    {item.title}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)] shrink-0">{kind}</span>
                </div>
                <div className="text-[12px] text-[var(--text-muted)] truncate mt-0.5">
                  {item.summary}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Curated workflow packs strip */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Multi-step workflows
          </span>
          <div className="flex items-center gap-3">
            {activePackId && (
              <button
                type="button"
                onClick={() => onOpenWorkflow(activePackId)}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent-text)] hover:underline"
              >
                Run step-by-step
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {activePackId && (
              <button
                type="button"
                onClick={() => {
                  setActivePackId(null);
                  setPage(1);
                }}
                className="text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Clear
              </button>
            )}
          </div>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {workflowPacks.map((pack) => {
            const active = pack.id === activePackId;
            return (
              <button
                key={pack.id}
                type="button"
                onClick={() => {
                  setActivePackId(active ? null : pack.id);
                  setPage(1);
                }}
                className={`shrink-0 px-3 py-2 rounded-lg border text-left transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <div
                  className={`text-[12.5px] font-medium whitespace-nowrap ${
                    active ? 'text-[var(--accent-text)]' : 'text-[var(--text-primary)]'
                  }`}
                >
                  {pack.name}
                </div>
                <div className="text-[11.5px] text-[var(--text-muted)] tabular-nums mt-0.5 whitespace-nowrap">
                  {pack.promptIds.length} chained steps
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom folders & collections strip */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Folders &amp; collections
          </span>
          <div className="flex items-center gap-3">
            {activeFolder && (
              <button
                type="button"
                onClick={() => {
                  onDeleteFolder(activeFolder.id);
                  setActiveFolderId(null);
                  setPage(1);
                  onNotify('info', `Removed folder "${activeFolder.name}"`);
                }}
                className="inline-flex items-center gap-1 text-[12px] text-[var(--danger)] hover:underline"
              >
                <Trash2 className="w-3 h-3" />
                Delete "{activeFolder.name}"
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowNewFolder((v) => !v)}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent-text)] hover:underline"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              New folder
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveFolderId(null);
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg border text-[12.5px] transition-colors whitespace-nowrap tabular-nums ${
              activeFolderId === null
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium'
                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            All ({prompts.length})
          </button>
          {folders.map((folder) => {
            const active = activeFolderId === folder.id;
            const count = folderCounts.get(folder.id) || 0;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => {
                  setActiveFolderId(active ? null : folder.id);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12.5px] transition-colors whitespace-nowrap tabular-nums ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <Folder className="w-3.5 h-3.5 shrink-0" />
                {folder.name} ({count})
              </button>
            );
          })}
          {showNewFolder && (
            <form
              className="inline-flex items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = newFolderName.trim();
                if (!trimmed) return;
                onCreateFolder(trimmed);
                setNewFolderName('');
                setShowNewFolder(false);
                onNotify('success', `Created folder "${trimmed}"`);
              }}
            >
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name…"
                autoFocus
                className="w-40 px-2.5 py-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12.5px] text-[var(--text-primary)]"
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded-lg bg-[var(--accent)] text-white text-[12px] font-medium"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowNewFolder(false);
                  setNewFolderName('');
                }}
                className="text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Filter & search toolbar */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search titles, summaries, tags, or use cases…  (press /)"
              aria-label="Search prompts"
              className="w-full pl-9 pr-8 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery('');
                  setPage(1);
                }}
                className="p-1 absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={categoryId}
              aria-label="Filter by category"
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-primary)]"
            >
              <option value="all">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={complexity}
              aria-label="Filter by complexity"
              onChange={(e) => {
                setComplexity(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-primary)]"
            >
              <option value="all">Any level</option>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>

            <select
              value={sortBy}
              aria-label="Sort prompts"
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-primary)]"
            >
              <option value="category">Sort: Category</option>
              <option value="title">Sort: Title A–Z</option>
              <option value="updated">Sort: Recently updated</option>
              <option value="version">Sort: Highest version</option>
              <option value="complexity">Sort: Complexity</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-[12.5px]">
            {(
              [
                ['all', `All (${prompts.length})`],
                ['favorites', `Favorites (${favoriteSet.size})`],
                ['custom', `Custom (${customCount})`],
                ['tested', `Tested (${testedCount})`],
              ] as Array<[ScopeFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setScope(key);
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-md whitespace-nowrap tabular-nums transition-colors ${
                  scope === key
                    ? 'bg-[var(--accent)] text-white font-medium'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={batchRunning || pageItems.length === 0}
              onClick={() => void runBatchSmokeTest()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-50 whitespace-nowrap"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              {batchRunning ? 'Testing…' : 'Smoke test top 5'}
            </button>

            <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                aria-label="Table view"
                onClick={() => setLayout('table')}
                className={`p-1.5 rounded-md ${
                  layout === 'table'
                    ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Grid view"
                onClick={() => setLayout('grid')}
                className={`p-1.5 rounded-md ${
                  layout === 'grid'
                    ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Results */}
      {pageItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] bg-arch-grid p-10 text-center space-y-3">
          <p className="text-[15px] font-semibold text-[var(--text-primary)]">
            No prompts match your current filters
          </p>
          <p className="text-[13px] text-[var(--text-muted)]">
            Try clearing a search term, switching categories, or removing the workflow pack filter.
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-[13px] font-medium hover:bg-[var(--accent-hover)]"
            >
              Reset all filters
            </button>
          )}
        </div>
      ) : layout === 'table' ? (
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 text-[11.5px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="w-10 pl-3 pr-1 py-2.5" aria-label="Favorite" />
                  <th className="px-3 py-2.5 font-semibold">Prompt</th>
                  <th className="px-3 py-2.5 font-semibold hidden md:table-cell">Category</th>
                  <th className="px-3 py-2.5 font-semibold hidden sm:table-cell text-right">Fields</th>
                  <th className="px-3 py-2.5 font-semibold hidden lg:table-cell">Level</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Version</th>
                  <th className="px-3 py-2.5 font-semibold hidden sm:table-cell text-right pr-4">Test status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {pageItems.map((item) => {
                  const fav = favoriteSet.has(item.id);
                  const latestTest = latestTestByPrompt.get(item.id);
                  const latestSuite = latestSuiteByPrompt.get(item.id);
                  return (
                    <tr
                      key={item.id}
                      onClick={() => onSelectPrompt(item)}
                      className="cursor-pointer hover:bg-[var(--bg-subtle)]/60 transition-colors"
                    >
                      <td
                        className="pl-3 pr-1 py-3 align-top"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(item.id);
                        }}
                      >
                        <button
                          type="button"
                          aria-label={fav ? `Remove ${item.title} from favorites` : `Save ${item.title} to favorites`}
                          className={`p-1 rounded hover:bg-[var(--bg-subtle)] ${
                            fav ? 'text-[var(--warning)]' : 'text-[var(--text-muted)]/60 hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Star className={`w-4 h-4 ${fav ? 'fill-current' : ''}`} />
                        </button>
                      </td>
                      <td className="px-3 py-3 max-w-md">
                        <div className="text-[13.5px] font-medium text-[var(--text-primary)] leading-snug">
                          {item.title}
                          {item.isCustom && (
                            <span className="ml-2 text-[11px] font-normal text-[var(--accent-text)]">
                              Custom
                            </span>
                          )}
                        </div>
                        <div className="text-[12.5px] text-[var(--text-muted)] line-clamp-1 mt-0.5">
                          {item.summary}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-[12.5px] text-[var(--text-secondary)] hidden md:table-cell whitespace-nowrap">
                        {categoryNameMap.get(item.categoryId) || item.categoryId}
                      </td>
                      <td className="px-3 py-3 text-[12.5px] text-[var(--text-secondary)] hidden sm:table-cell text-right tabular-nums">
                        {item.variables.length}
                      </td>
                      <td className="px-3 py-3 text-[12.5px] text-[var(--text-secondary)] hidden lg:table-cell capitalize">
                        {item.complexity}
                      </td>
                      <td className="px-3 py-3 text-[12.5px] font-mono text-[var(--text-secondary)] text-right tabular-nums">
                        v{item.version}
                      </td>
                      <td className="px-3 py-3 text-[12.5px] hidden sm:table-cell text-right pr-4 whitespace-nowrap tabular-nums">
                        {latestSuite && latestSuite.version === item.version ? (
                          <span
                            className={
                              latestSuite.passRate === 100
                                ? 'text-[var(--success)] font-medium'
                                : latestSuite.passRate >= 50
                                  ? 'text-[var(--warning)] font-medium'
                                  : 'text-[var(--danger)] font-medium'
                            }
                          >
                            {latestSuite.passed}/{latestSuite.total} passed · {latestSuite.passRate}%
                          </span>
                        ) : latestTest ? (() => {
                          const b = getTestBadgeLabel(latestTest.status, latestTest.checkResults, latestTest.rating);
                          return (
                            <span
                              className={
                                b.tone === 'success'
                                  ? 'text-[var(--success)] font-medium'
                                  : b.tone === 'danger'
                                    ? 'text-[var(--danger)] font-medium'
                                    : b.tone === 'warning'
                                      ? 'text-[var(--warning)] font-medium'
                                      : 'text-[var(--text-secondary)] font-medium'
                              }
                            >
                              {b.label}
                              {latestTest.latencyMs ? ` · ${(latestTest.latencyMs / 1000).toFixed(1)}s` : ''}
                            </span>
                          );
                        })() : (
                          <span className="text-[var(--text-muted)]">Untested</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {pageItems.map((item) => {
            const fav = favoriteSet.has(item.id);
            const latestTest = latestTestByPrompt.get(item.id);
            const latestSuite = latestSuiteByPrompt.get(item.id);
            return (
              <div
                key={item.id}
                onClick={() => onSelectPrompt(item)}
                className="group cursor-pointer rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3 hover:border-[var(--border-strong)] transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11.5px] text-[var(--text-muted)] truncate">
                      {categoryNameMap.get(item.categoryId)} · v{item.version}
                    </span>
                    <button
                      type="button"
                      aria-label={fav ? 'Remove favorite' : 'Add favorite'}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(item.id);
                      }}
                      className={`p-0.5 rounded shrink-0 ${
                        fav ? 'text-[var(--warning)]' : 'text-[var(--text-muted)]/60 hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${fav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                  <h3 className="text-[15px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-text)] leading-snug transition-colors">
                    {item.title}
                  </h3>
                  <p className="text-[13px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                    {item.summary}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-hairline)] text-[12px] text-[var(--text-muted)] tabular-nums">
                  <span>
                    {item.variables.length} fields · {item.complexity}
                  </span>
                  {latestSuite && latestSuite.version === item.version ? (
                    <span
                      className={
                        latestSuite.passRate === 100
                          ? 'text-[var(--success)] font-medium'
                          : latestSuite.passRate >= 50
                            ? 'text-[var(--warning)] font-medium'
                            : 'text-[var(--danger)] font-medium'
                      }
                    >
                      {latestSuite.passed}/{latestSuite.total} · {latestSuite.passRate}%
                    </span>
                  ) : latestTest ? (() => {
                    const b = getTestBadgeLabel(latestTest.status, latestTest.checkResults, latestTest.rating);
                    return (
                      <span
                        className={
                          b.tone === 'success'
                            ? 'text-[var(--success)] font-medium'
                            : b.tone === 'danger'
                              ? 'text-[var(--danger)] font-medium'
                              : b.tone === 'warning'
                                ? 'text-[var(--warning)] font-medium'
                                : 'text-[var(--text-secondary)] font-medium'
                        }
                      >
                        {b.label}
                      </span>
                    );
                  })() : item.isCustom ? (
                    <span className="text-[var(--accent-text)]">Custom</span>
                  ) : (
                    <span>Ready</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-[var(--text-muted)] pt-1">
        <div className="flex items-center gap-3 tabular-nums">
          <span>
            Showing {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, filtered.length)} of {filtered.length}
          </span>
          <label className="inline-flex items-center gap-1.5">
            <span>Per page</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="px-2 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
            >
              <option value={12}>12</option>
              <option value={18}>18</option>
              <option value={30}>30</option>
              <option value={50}>50</option>
            </select>
          </label>
        </div>

        <div className="flex items-center gap-1.5 tabular-nums">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] disabled:opacity-40 hover:bg-[var(--bg-subtle)]"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>
          <span className="px-2">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] disabled:opacity-40 hover:bg-[var(--bg-subtle)]"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
