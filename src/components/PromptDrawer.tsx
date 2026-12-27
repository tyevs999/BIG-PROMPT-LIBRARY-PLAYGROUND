import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FlaskConical,
  FolderPlus,
  GitBranch,
  GitCompare,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { CATEGORIES } from '../data/index.ts';
import { evaluateChecks, getTestBadgeLabel } from '../lib/checks.ts';
import { PLATFORMS, composeForPlatform, estimatePromptCost } from '../lib/compose.ts';
import { copyToClipboard, downloadTextFile, slugifyFilename } from '../lib/download.ts';
import { buildExportBundles, buildIntegrationSnippets } from '../lib/exports.ts';
import { buildDefaultValues, buildSampleValues, renderPrompt } from '../lib/render.ts';
import { redactSensitiveText, scanForRisks } from '../lib/safety.ts';
import type {
  FixtureRunResult,
  InputProfile,
  PromptCheck,
  PromptCheckType,
  PromptFixture,
  PromptFolder,
  PromptItem,
  PromptTestRecord,
  PromptVariablePreset,
  SuiteRunRecord,
  VariableValue,
} from '../types.ts';
import type { ApiHealthState } from '../store/useLibraryStore.ts';
import { DiffViewer } from './DiffViewer.tsx';
import { MarkdownView } from './MarkdownView.tsx';
import { PromptCardModal } from './PromptCardModal.tsx';

interface PromptDrawerProps {
  prompt: PromptItem | null;
  isFavorite: boolean;
  profiles: InputProfile[];
  folders: PromptFolder[];
  assignedFolderIds: string[];
  presets: PromptVariablePreset[];
  fixtures: PromptFixture[];
  suiteRuns: SuiteRunRecord[];
  defaultProfileId: string | null;
  defaultPlatform: string;
  tests: PromptTestRecord[];
  checks: PromptCheck[];
  apiHealth: ApiHealthState;
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onToggleFolder: (promptId: string, folderId: string) => void;
  onSavePreset: (promptId: string, name: string, values: Record<string, VariableValue>) => void;
  onDeletePreset: (promptId: string, presetId: string) => void;
  onSaveFixture: (promptId: string, name: string, values: Record<string, VariableValue>) => void;
  onDeleteFixture: (promptId: string, fixtureId: string) => void;
  onRecordSuiteRun: (run: Omit<SuiteRunRecord, 'id'>) => SuiteRunRecord;
  onEdit: (prompt: PromptItem) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onRestoreVersion: (promptId: string, version: number) => void;
  onOpenPlayground: (prompt: PromptItem, values: Record<string, VariableValue>) => void;
  onSaveChecks: (promptId: string, checks: PromptCheck[]) => void;
  onRecordTest: (record: Omit<PromptTestRecord, 'id'>) => PromptTestRecord;
  onRateTest: (testId: string, rating: 'good' | 'needs-work' | undefined) => void;
  onChangeDefaultPlatform: (platformId: string) => void;
  onNotify: (kind: 'info' | 'success' | 'warning' | 'error', title: string, message?: string) => void;
}

type DrawerTab = 'intake' | 'send' | 'versions';

export function PromptDrawer({
  prompt,
  isFavorite,
  profiles,
  folders,
  assignedFolderIds,
  presets,
  fixtures,
  suiteRuns,
  defaultProfileId,
  defaultPlatform,
  tests,
  checks,
  apiHealth,
  onClose,
  onToggleFavorite,
  onToggleFolder,
  onSavePreset,
  onDeletePreset,
  onSaveFixture,
  onDeleteFixture,
  onRecordSuiteRun,
  onEdit,
  onDuplicate,
  onDelete,
  onRestoreVersion,
  onOpenPlayground,
  onSaveChecks,
  onRecordTest,
  onRateTest,
  onChangeDefaultPlatform,
  onNotify,
}: PromptDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>('intake');
  const [values, setValues] = useState<Record<string, VariableValue>>({});
  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [model, setModel] = useState<string>('gemini-helium');
  const [thinkingLevel, setThinkingLevel] = useState<string>('low');
  const [running, setRunning] = useState(false);
  const [lastOutput, setLastOutput] = useState<PromptTestRecord | null>(null);
  const [runError, setRunError] = useState<{ message: string; hint?: string } | null>(null);

  const [exportKey, setExportKey] = useState<'markdown' | 'customGpt' | 'claudeProject' | 'geminiGem' | 'json'>('markdown');
  const [snippetKey, setSnippetKey] = useState<'gemini-ts' | 'openai-ts' | 'anthropic-ts' | 'python-gemini' | 'curl'>('gemini-ts');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Folders, card, presets, fixtures & suite runner state
  const [cardOpen, setCardOpen] = useState(false);
  const [folderMenuOpen, setFolderMenuOpen] = useState(false);
  const [showPresetForm, setShowPresetForm] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [showFixtureForm, setShowFixtureForm] = useState(false);
  const [fixtureName, setFixtureName] = useState('');
  const [suiteRunning, setSuiteRunning] = useState(false);
  const [suiteProgress, setSuiteProgress] = useState<string>('');
  const [suiteError, setSuiteError] = useState<string | null>(null);
  const [expandedFixtureId, setExpandedFixtureId] = useState<string | null>(null);
  const [compareFixtureId, setCompareFixtureId] = useState<string>('');

  // Version comparison state
  const [verA, setVerA] = useState<number>(1);
  const [verB, setVerB] = useState<number>(1);
  const [comparing, setComparing] = useState(false);
  const [compareResult, setCompareResult] = useState<{
    variantA: { outputText: string; latencyMs: number; inputTokens: number; outputTokens: number; estimatedCostUsd: number };
    variantB: { outputText: string; latencyMs: number; inputTokens: number; outputTokens: number; estimatedCostUsd: number };
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newCheckType, setNewCheckType] = useState<PromptCheckType>('has-heading');
  const [newCheckValue, setNewCheckValue] = useState('');

  const promptTests = useMemo(
    () => (prompt ? tests.filter((t) => t.promptId === prompt.id) : []),
    [tests, prompt]
  );

  const promptSuiteRuns = useMemo(
    () => (prompt ? suiteRuns.filter((r) => r.promptId === prompt.id) : []),
    [suiteRuns, prompt]
  );

  const latestSuiteByVersion = useMemo(() => {
    const map = new Map<number, SuiteRunRecord>();
    for (const run of promptSuiteRuns) {
      if (!map.has(run.version)) {
        map.set(run.version, run);
      }
    }
    return map;
  }, [promptSuiteRuns]);

  const latestSuite = promptSuiteRuns[0] || null;
  const assignedFolderNames = useMemo(
    () => folders.filter((f) => assignedFolderIds.includes(f.id)).map((f) => f.name),
    [folders, assignedFolderIds]
  );

  // Reset form state when prompt switches
  useEffect(() => {
    if (!prompt) return;
    const base = buildDefaultValues(prompt.variables);
    if (defaultProfileId) {
      const prof = profiles.find((p) => p.id === defaultProfileId);
      if (prof) {
        for (const [k, v] of Object.entries(prof.values)) {
          if (prompt.variables.some((pv) => pv.key === k)) {
            base[k] = Array.isArray(v) ? [...v] : v;
          }
        }
        setSelectedProfileId(prof.id);
      } else {
        setSelectedProfileId('');
      }
    } else {
      setSelectedProfileId('');
    }
    setValues(base);
    setTab('intake');
    setLastOutput(null);
    setRunError(null);
    setCompareResult(null);
    setConfirmDelete(false);
    setCardOpen(false);
    setFolderMenuOpen(false);
    setShowPresetForm(false);
    setPresetName('');
    setShowFixtureForm(false);
    setFixtureName('');
    setSuiteError(null);
    setExpandedFixtureId(null);
    setCompareFixtureId('');
    const versions = prompt.versions.map((v) => v.version).sort((a, b) => a - b);
    setVerB(versions[versions.length - 1] ?? prompt.version);
    setVerA(versions.length > 1 ? versions[versions.length - 2] : versions[0] ?? prompt.version);
  }, [prompt?.id]);

  // Keep version selectors valid if versions update after restore/edit
  useEffect(() => {
    if (!prompt) return;
    const versions = prompt.versions.map((v) => v.version).sort((a, b) => a - b);
    if (!versions.includes(verB)) setVerB(versions[versions.length - 1] ?? prompt.version);
    if (!versions.includes(verA)) setVerA(versions.length > 1 ? versions[versions.length - 2] : versions[0] ?? prompt.version);
  }, [prompt?.version]);

  const rendered = useMemo(() => {
    if (!prompt) return null;
    return renderPrompt(prompt.body, prompt.systemPrompt, prompt.variables, values);
  }, [prompt, values]);

  const safety = useMemo(() => {
    if (!rendered) return null;
    return scanForRisks(`${rendered.renderedSystem}\n${rendered.rendered}`, values);
  }, [rendered, values]);

  const estimate = useMemo(() => {
    if (!rendered) return null;
    return estimatePromptCost(rendered.renderedSystem, rendered.rendered, model);
  }, [rendered, model]);

  const composed = useMemo(() => {
    if (!rendered) return null;
    return composeForPlatform(defaultPlatform, rendered.rendered, rendered.renderedSystem);
  }, [defaultPlatform, rendered]);

  const exportBundles = useMemo(() => {
    if (!prompt || !rendered) return null;
    return buildExportBundles({
      name: prompt.title,
      systemPrompt: rendered.renderedSystem,
      prompt: rendered.rendered,
      variables: prompt.variables,
    });
  }, [prompt, rendered]);

  const snippets = useMemo(() => {
    if (!rendered) return null;
    return buildIntegrationSnippets(rendered.renderedSystem, rendered.rendered);
  }, [rendered]);

  if (!prompt || !rendered || !safety || !estimate || !composed || !exportBundles || !snippets) {
    return null;
  }

  const category = CATEGORIES.find((c) => c.id === prompt.categoryId);
  const versionObjA = prompt.versions.find((v) => v.version === verA) || prompt.versions[0];
  const versionObjB = prompt.versions.find((v) => v.version === verB) || prompt.versions[0];

  function flashCopy(id: string, text: string, label: string) {
    void copyToClipboard(text).then((ok) => {
      if (ok) {
        setCopiedId(id);
        onNotify('success', `${label} copied`);
        setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
      } else {
        onNotify('warning', 'Clipboard blocked', 'Select the text and copy manually.');
      }
    });
  }

  function applyProfile(profileId: string) {
    setSelectedProfileId(profileId);
    if (!profileId || !prompt) return;
    const prof = profiles.find((p) => p.id === profileId);
    if (!prof) return;
    setValues((prev) => {
      const next = { ...prev };
      for (const [k, v] of Object.entries(prof.values)) {
        if (prompt.variables.some((pv) => pv.key === k)) {
          next[k] = Array.isArray(v) ? [...v] : v;
        }
      }
      return next;
    });
    onNotify('info', `Applied profile: ${prof.name}`);
  }

  function applyValuesMap(source: Record<string, VariableValue>, label: string) {
    if (!prompt) return;
    setValues((prev) => {
      const next = { ...prev };
      for (const [k, v] of Object.entries(source)) {
        if (prompt.variables.some((pv) => pv.key === k)) {
          next[k] = Array.isArray(v) ? [...v] : v;
        }
      }
      return next;
    });
    onNotify('info', label);
  }

  function fillSamples() {
    if (!prompt) return;
    setValues(buildSampleValues(prompt.variables));
    onNotify('info', 'Filled sample answers');
  }

  function redactAllInputs() {
    setValues((prev) => {
      const next: Record<string, VariableValue> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (typeof v === 'string') {
          next[k] = redactSensitiveText(v);
        } else if (Array.isArray(v)) {
          next[k] = v.map((item) => redactSensitiveText(item));
        } else {
          next[k] = v;
        }
      }
      return next;
    });
    onNotify('success', 'Sensitive values redacted');
  }

  async function runApiTest() {
    if (!prompt || !rendered) return;
    setRunError(null);
    setRunning(true);
    try {
      const res = await fetch('/api/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: rendered.rendered,
          systemPrompt: rendered.renderedSystem,
          model,
          thinkingLevel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error?.message || 'Test execution failed.';
        const hint = data?.error?.hint;
        setRunError({ message: msg, hint });
        onRecordTest({
          promptId: prompt.id,
          version: prompt.version,
          model,
          thinkingLevel,
          status: 'fail',
          latencyMs: 0,
          inputTokens: estimate?.inputTokens || 0,
          outputTokens: 0,
          estimatedCostUsd: 0,
          outputText: '',
          renderedPrompt: rendered.rendered,
          error: msg,
          testedAt: new Date().toISOString(),
        });
        onNotify('error', 'API test failed', msg);
        return;
      }

      const rawOutput = String(data.outputText || '');
      const checkResults = checks.length > 0 ? evaluateChecks(rawOutput, checks) : undefined;
      const allChecksPassed = checkResults ? checkResults.every((c) => c.passed) : true;
      const passed = Boolean(rawOutput.trim()) && allChecksPassed;

      const saved = onRecordTest({
        promptId: prompt.id,
        version: prompt.version,
        model: data.model || model,
        thinkingLevel: data.thinkingLevel || thinkingLevel,
        status: passed ? 'pass' : 'fail',
        latencyMs: data.latencyMs || 0,
        inputTokens: data.inputTokens || 0,
        outputTokens: data.outputTokens || 0,
        estimatedCostUsd: data.estimatedCostUsd || 0,
        outputText: rawOutput,
        renderedPrompt: rendered.rendered,
        checkResults,
        testedAt: data.testedAt || new Date().toISOString(),
      });
      setLastOutput(saved);
      if (!passed && checkResults) {
        const failedCount = checkResults.filter((c) => !c.passed).length;
        onNotify('warning', `Output failed ${failedCount} check${failedCount === 1 ? '' : 's'}`);
      } else {
        onNotify(
          'success',
          checkResults ? `All ${checkResults.length} checks passed` : 'Response received',
          `${(saved.latencyMs / 1000).toFixed(2)}s · ${saved.outputTokens} est. output tokens`
        );
      }
    } catch {
      const msg = 'Network error reaching the test server.';
      setRunError({ message: msg, hint: 'Verify the server is running and retry.' });
      onNotify('error', 'Connection error', msg);
    } finally {
      setRunning(false);
    }
  }

  async function runFixtureSuite(targetVersionNumber?: number) {
    if (!prompt || fixtures.length === 0) return;
    const versionObj = targetVersionNumber
      ? prompt.versions.find((v) => v.version === targetVersionNumber)
      : prompt.versions.find((v) => v.version === prompt.version);
    if (!versionObj) return;

    setSuiteRunning(true);
    setSuiteError(null);
    setSuiteProgress(`Running ${fixtures.length} fixture${fixtures.length === 1 ? '' : 's'} on v${versionObj.version}…`);

    const allResults: FixtureRunResult[] = [];
    try {
      for (let i = 0; i < fixtures.length; i += 5) {
        const chunk = fixtures.slice(i, i + 5);
        setSuiteProgress(
          `Running v${versionObj.version}: ${Math.min(i + chunk.length, fixtures.length)} of ${fixtures.length}…`
        );
        const items = chunk.map((fix) => {
          const r = renderPrompt(versionObj.body, versionObj.systemPrompt, versionObj.variables, fix.values);
          return { id: fix.id, prompt: r.rendered, systemPrompt: r.renderedSystem };
        });
        const res = await fetch('/api/test/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, items }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error?.message || 'Fixture suite request failed.');
        }
        const batchResults = Array.isArray(data.results) ? data.results : [];
        for (const br of batchResults) {
          const fix = chunk.find((f) => f.id === br.id);
          if (!fix) continue;
          const outText = String(br.outputText || '');
          const checkResults = checks.length > 0 ? evaluateChecks(outText, checks) : [];
          const checksOk = checkResults.every((c) => c.passed);
          const passed = br.status === 'pass' && Boolean(outText.trim()) && checksOk;
          allResults.push({
            fixtureId: fix.id,
            fixtureName: fix.name,
            passed,
            latencyMs: Number(br.latencyMs || 0),
            outputTokens: Number(br.outputTokens || 0),
            outputText: outText,
            error: br.error ? String(br.error) : undefined,
            checkResults,
          });
        }
      }

      const passedCount = allResults.filter((r) => r.passed).length;
      const total = allResults.length;
      const passRate = total > 0 ? Math.round((passedCount / total) * 100) : 0;
      const avgLatencyMs =
        total > 0 ? Math.round(allResults.reduce((acc, r) => acc + r.latencyMs, 0) / total) : 0;

      onRecordSuiteRun({
        promptId: prompt.id,
        version: versionObj.version,
        model,
        total,
        passed: passedCount,
        passRate,
        avgLatencyMs,
        results: allResults,
        ranAt: new Date().toISOString(),
      });

      onNotify(
        passedCount === total ? 'success' : 'warning',
        `Suite v${versionObj.version}: ${passedCount}/${total} passed (${passRate}%)`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to run fixture suite.';
      setSuiteError(msg);
      onNotify('error', 'Fixture suite failed', msg);
    } finally {
      setSuiteRunning(false);
      setSuiteProgress('');
    }
  }

  async function runCompareVersions() {
    if (!prompt || !versionObjA || !versionObjB) return;
    setComparing(true);
    setCompareResult(null);
    setRunError(null);
    const chosenFixture = compareFixtureId ? fixtures.find((f) => f.id === compareFixtureId) : null;
    const activeValues = chosenFixture ? chosenFixture.values : values;
    const rA = renderPrompt(versionObjA.body, versionObjA.systemPrompt, versionObjA.variables, activeValues);
    const rB = renderPrompt(versionObjB.body, versionObjB.systemPrompt, versionObjB.variables, activeValues);
    try {
      const res = await fetch('/api/test/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          thinkingLevel,
          variantA: { prompt: rA.rendered, systemPrompt: rA.renderedSystem },
          variantB: { prompt: rB.rendered, systemPrompt: rB.renderedSystem },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRunError({ message: data?.error?.message || 'Comparison failed.', hint: data?.error?.hint });
        return;
      }
      setCompareResult({ variantA: data.variantA, variantB: data.variantB });
      onNotify(
        'success',
        `Compared v${versionObjA.version} vs v${versionObjB.version}${chosenFixture ? ` (${chosenFixture.name})` : ''}`
      );
    } catch {
      setRunError({ message: 'Failed to reach comparison endpoint.' });
    } finally {
      setComparing(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-950/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={prompt.title}
    >
      <button
        type="button"
        aria-label="Close drawer backdrop"
        onClick={onClose}
        className="flex-1 cursor-default"
      />
      <aside className="relative w-full max-w-2xl h-full flex flex-col bg-[var(--bg-surface)] border-l border-[var(--border-hairline)] shadow-2xl animate-drawer-in">
        {/* Header */}
        <div className="px-5 pt-4 pb-3 border-b border-[var(--border-hairline)] space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11.5px] text-[var(--text-muted)] tracking-wide truncate">
                {category?.name || 'Prompt'} · v{prompt.version} · {prompt.complexity}
                {prompt.isCustom ? ' · Custom' : ''}
              </div>
              <h2 className="text-[18px] font-semibold tracking-tight text-[var(--text-primary)] mt-0.5 leading-snug">
                {prompt.title}
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                {prompt.summary}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => flashCopy('header-copy', composed.textToCopy, 'Prompt')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12px] font-medium whitespace-nowrap transition-colors"
            >
              {copiedId === 'header-copy' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              Copy prompt
            </button>
            <button
              type="button"
              onClick={() => onToggleFavorite(prompt.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[12px] font-medium whitespace-nowrap transition-colors ${
                isFavorite
                  ? 'border-[var(--warning)]/40 bg-[var(--warning-soft)] text-[var(--warning)]'
                  : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
              {isFavorite ? 'Saved' : 'Favorite'}
            </button>
            <button
              type="button"
              onClick={() => onOpenPlayground(prompt, values)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Playground
            </button>
            <button
              type="button"
              onClick={() => onEdit(prompt)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              New version
            </button>
            <button
              type="button"
              onClick={() => {
                onDuplicate(prompt.id);
                onNotify('success', 'Forked as custom prompt');
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap"
            >
              <GitBranch className="w-3.5 h-3.5" />
              Fork
            </button>
            <button
              type="button"
              onClick={() => setFolderMenuOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[12px] font-medium whitespace-nowrap transition-colors ${
                assignedFolderIds.length > 0 || folderMenuOpen
                  ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Folders{assignedFolderIds.length > 0 ? ` (${assignedFolderIds.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setCardOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              Share card
            </button>
            {prompt.isCustom &&
              (confirmDelete ? (
                <button
                  type="button"
                  onClick={() => {
                    onDelete(prompt.id);
                    onClose();
                    onNotify('info', 'Custom prompt deleted');
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--danger)] text-white text-[12px] font-medium whitespace-nowrap"
                >
                  Confirm delete
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              ))}
          </div>

          {folderMenuOpen && (
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 flex flex-wrap items-center gap-2 text-[12px]">
              <span className="text-[var(--text-muted)] mr-1">Assign to folders:</span>
              {folders.length === 0 ? (
                <span className="text-[var(--text-muted)]">No custom folders yet. Create one in the Library view.</span>
              ) : (
                folders.map((f) => {
                  const active = assignedFolderIds.includes(f.id);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onToggleFolder(prompt.id, f.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      {active && <Check className="w-3 h-3" />}
                      {f.name}
                    </button>
                  );
                })
              )}
            </div>
          )}

          {/* Underline tabs */}
          <div className="flex items-center gap-5 pt-1 -mb-3">
            {(
              [
                ['intake', 'Intake & Test'],
                ['send', 'Preview & Send'],
                ['versions', `Versions (${prompt.versions.length})`],
              ] as Array<[DrawerTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`pb-2.5 text-[13px] font-medium border-b-2 transition-colors whitespace-nowrap ${
                  tab === key
                    ? 'border-[var(--accent)] text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {tab === 'intake' && (
            <>
              {/* Profile / sample / preset quick controls */}
              <div className="space-y-2.5 pb-3 border-b border-[var(--border-hairline)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <label htmlFor="drawer-profile" className="text-[12px] text-[var(--text-muted)] whitespace-nowrap">
                      Auto-fill profile
                    </label>
                    <select
                      id="drawer-profile"
                      value={selectedProfileId}
                      onChange={(e) => applyProfile(e.target.value)}
                      className="px-2.5 py-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[12.5px] text-[var(--text-primary)]"
                    >
                      <option value="">None</option>
                      {profiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-3">
                    {prompt.variables.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowPresetForm((v) => !v);
                          setShowFixtureForm(false);
                        }}
                        className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap"
                      >
                        <Save className="w-3 h-3" />
                        Save preset
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={fillSamples}
                      className="text-[12px] font-medium text-[var(--accent-text)] hover:underline whitespace-nowrap"
                    >
                      Fill sample answers
                    </button>
                  </div>
                </div>

                {(presets.length > 0 || showPresetForm) && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                    <span className="text-[var(--text-muted)] mr-1">Presets:</span>
                    {presets.map((preset) => (
                      <span
                        key={preset.id}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5"
                      >
                        <button
                          type="button"
                          onClick={() => applyValuesMap(preset.values, `Loaded preset: ${preset.name}`)}
                          className="text-[var(--text-primary)] hover:text-[var(--accent-text)] font-medium"
                        >
                          {preset.name}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete preset ${preset.name}`}
                          onClick={() => onDeletePreset(prompt.id, preset.id)}
                          className="text-[var(--text-muted)] hover:text-[var(--danger)]"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    {showPresetForm && (
                      <form
                        className="inline-flex items-center gap-1.5"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const trimmed = presetName.trim();
                          if (!trimmed) return;
                          onSavePreset(prompt.id, trimmed, values);
                          setPresetName('');
                          setShowPresetForm(false);
                          onNotify('success', `Saved preset "${trimmed}"`);
                        }}
                      >
                        <input
                          type="text"
                          value={presetName}
                          onChange={(e) => setPresetName(e.target.value)}
                          placeholder="Preset name (e.g. Q1 launch)"
                          autoFocus
                          className="w-44 px-2 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] text-[var(--text-primary)]"
                        />
                        <button
                          type="submit"
                          className="px-2 py-0.5 rounded bg-[var(--accent)] text-white text-[11.5px] font-medium"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowPresetForm(false);
                            setPresetName('');
                          }}
                          className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        >
                          Cancel
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>

              {/* Dynamic intake form */}
              <div className="space-y-3.5">
                {prompt.variables.length === 0 ? (
                  <p className="text-[13px] text-[var(--text-muted)]">
                    This prompt has no intake variables. Run it directly below.
                  </p>
                ) : (
                  prompt.variables.map((v) => {
                    const current = values[v.key];
                    const isMissing = rendered.missingFields.some((m) => m.key === v.key);
                    return (
                      <div key={v.key} className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <label className="text-[12.5px] font-medium text-[var(--text-primary)]">
                            {v.label}
                            {v.required && <span className="text-[var(--danger)] ml-0.5">*</span>}
                          </label>
                          <span className="font-mono text-[11px] text-[var(--text-muted)]">
                            {`{{${v.key}}}`}
                          </span>
                        </div>
                        {v.help && (
                          <p className="text-[11.5px] text-[var(--text-muted)]">{v.help}</p>
                        )}

                        {v.type === 'textarea' && (
                          <textarea
                            rows={3}
                            value={String(current ?? '')}
                            placeholder={v.placeholder}
                            onChange={(e) => setValues((prev) => ({ ...prev, [v.key]: e.target.value }))}
                            className={`w-full px-3 py-2 rounded-lg border bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] ${
                              isMissing ? 'border-[var(--border-strong)]' : 'border-[var(--border-hairline)]'
                            }`}
                          />
                        )}

                        {v.type === 'text' && (
                          <input
                            type="text"
                            value={String(current ?? '')}
                            placeholder={v.placeholder}
                            onChange={(e) => setValues((prev) => ({ ...prev, [v.key]: e.target.value }))}
                            className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                          />
                        )}

                        {v.type === 'number' && (
                          <input
                            type="number"
                            value={current === '' || current === undefined ? '' : String(current)}
                            placeholder={v.placeholder}
                            onChange={(e) =>
                              setValues((prev) => ({
                                ...prev,
                                [v.key]: e.target.value === '' ? '' : Number(e.target.value),
                              }))
                            }
                            className="w-36 px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
                          />
                        )}

                        {(v.type === 'dropdown' || v.type === 'select') && (
                          <select
                            value={String(current ?? '')}
                            onChange={(e) => setValues((prev) => ({ ...prev, [v.key]: e.target.value }))}
                            className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                          >
                            <option value="">Select…</option>
                            {v.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        )}

                        {v.type === 'radio' && (
                          <div className="flex flex-wrap gap-2 pt-0.5">
                            {v.options.map((opt) => {
                              const selected = current === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => setValues((prev) => ({ ...prev, [v.key]: opt }))}
                                  className={`px-2.5 py-1 rounded-md border text-[12px] transition-colors ${
                                    selected
                                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium'
                                      : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {v.type === 'multiselect' && (
                          <div className="flex flex-wrap gap-2 pt-0.5">
                            {v.options.map((opt) => {
                              const list = Array.isArray(current) ? current : [];
                              const checked = list.includes(opt);
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() =>
                                    setValues((prev) => {
                                      const prevList = Array.isArray(prev[v.key]) ? (prev[v.key] as string[]) : [];
                                      return {
                                        ...prev,
                                        [v.key]: checked
                                          ? prevList.filter((item) => item !== opt)
                                          : [...prevList, opt],
                                      };
                                    })
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[12px] transition-colors ${
                                    checked
                                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium'
                                      : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                                  }`}
                                >
                                  {checked && <Check className="w-3 h-3" />}
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {v.type === 'checkbox' && (
                          <label className="inline-flex items-center gap-2 text-[13px] text-[var(--text-secondary)] pt-0.5">
                            <input
                              type="checkbox"
                              checked={Boolean(current)}
                              onChange={(e) => setValues((prev) => ({ ...prev, [v.key]: e.target.checked }))}
                            />
                            <span>{v.placeholder || 'Enable this option'}</span>
                          </label>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Safety scan notice */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-[12.5px] ${
                  safety.hasHighSeverity
                    ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                    : safety.hasWarnings
                      ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                      : 'bg-[var(--success-soft)] text-[var(--success)]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {safety.hasWarnings ? (
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                  )}
                  <span>{safety.summary}</span>
                </div>
                {safety.findings.some((f) => f.source === 'prompt') && (
                  <button
                    type="button"
                    onClick={redactAllInputs}
                    className="px-2.5 py-1 rounded border border-current text-[11.5px] font-medium whitespace-nowrap hover:opacity-80"
                  >
                    Redact secrets
                  </button>
                )}
              </div>

              {/* Live API test controls */}
              <div className="pt-4 border-t border-[var(--border-hairline)] space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="flex flex-wrap items-end gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-[11.5px] font-medium text-[var(--text-muted)]">Model</span>
                      <select
                        value={model}
                        onChange={(e) => setModel(e.target.value)}
                        className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[12.5px] text-[var(--text-primary)]"
                      >
                        {apiHealth.models.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11.5px] font-medium text-[var(--text-muted)]">Thinking</span>
                      <select
                        value={thinkingLevel}
                        onChange={(e) => setThinkingLevel(e.target.value)}
                        className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[12.5px] text-[var(--text-primary)]"
                      >
                        <option value="minimal">Minimal</option>
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={running}
                    onClick={() => void runApiTest()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-white text-[13px] font-medium whitespace-nowrap transition-colors"
                  >
                    <FlaskConical className="w-4 h-4" />
                    {running ? 'Running test…' : 'Run API test'}
                  </button>
                </div>

                <div className="text-[12px] text-[var(--text-muted)] tabular-nums">
                  Est. {estimate.inputTokens.toLocaleString()} input tokens · ~${estimate.estimatedCostUsd.toFixed(5)} per run · Live tests run on Gemini (re-check formatting on other models)
                  {!apiHealth.apiReady && apiHealth.checked && (
                    <span className="text-[var(--warning)] ml-2">
                      · Configure server API key in Settings &gt; Secrets to run live tests
                    </span>
                  )}
                </div>

                {/* Output quality checks (assertions) */}
                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 p-3 space-y-2">
                  <div className="text-[12px] font-medium text-[var(--text-primary)]">
                    Output checks ({checks.length})
                    <span className="ml-2 font-normal text-[var(--text-muted)]">
                      Verify the response meets your rules instead of just returning text
                    </span>
                  </div>
                  {checks.length > 0 && (
                    <div className="space-y-1">
                      {checks.map((c) => (
                        <div key={c.id} className="flex items-center justify-between gap-2 text-[12px] text-[var(--text-secondary)]">
                          <span>{c.label}</span>
                          <button
                            type="button"
                            onClick={() => onSaveChecks(prompt.id, checks.filter((x) => x.id !== c.id))}
                            className="text-[var(--text-muted)] hover:text-[var(--danger)]"
                            aria-label="Remove check"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <select
                      value={newCheckType}
                      onChange={(e) => setNewCheckType(e.target.value as PromptCheckType)}
                      className="px-2 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] text-[var(--text-primary)]"
                    >
                      <option value="has-heading">Has Markdown heading</option>
                      <option value="valid-json">Valid JSON</option>
                      <option value="contains">Must include text</option>
                      <option value="not-contains">Must exclude text</option>
                      <option value="max-words">Max word count</option>
                    </select>
                    {(newCheckType === 'contains' || newCheckType === 'not-contains' || newCheckType === 'max-words') && (
                      <input
                        type={newCheckType === 'max-words' ? 'number' : 'text'}
                        value={newCheckValue}
                        onChange={(e) => setNewCheckValue(e.target.value)}
                        placeholder={newCheckType === 'max-words' ? '300' : 'keyword or phrase'}
                        className="w-36 px-2 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] text-[var(--text-primary)]"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const val = newCheckValue.trim();
                        if ((newCheckType === 'contains' || newCheckType === 'not-contains') && !val) return;
                        const label =
                          newCheckType === 'has-heading'
                            ? 'Uses Markdown headings'
                            : newCheckType === 'valid-json'
                              ? 'Returns valid JSON'
                              : newCheckType === 'max-words'
                                ? `Under ${val || '300'} words`
                                : newCheckType === 'contains'
                                  ? `Includes "${val}"`
                                  : `Excludes "${val}"`;
                        const next: PromptCheck = {
                          id: `chk-${Date.now().toString(36)}`,
                          type: newCheckType,
                          label,
                          value: newCheckType === 'max-words' ? val || '300' : val,
                        };
                        onSaveChecks(prompt.id, [...checks, next]);
                        setNewCheckValue('');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    >
                      <Plus className="w-3 h-3" />
                      Add check
                    </button>
                  </div>
                </div>

                {/* Saved test fixtures & regression suite runner */}
                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[12px] font-medium text-[var(--text-primary)]">
                        Saved test fixtures ({fixtures.length})
                      </div>
                      <p className="text-[11.5px] text-[var(--text-muted)]">
                        Save reusable inputs and run them all against your checks to track version pass rates.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowFixtureForm((v) => !v);
                          setShowPresetForm(false);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3" />
                        Save current inputs
                      </button>
                      <button
                        type="button"
                        disabled={suiteRunning || fixtures.length === 0}
                        onClick={() => void runFixtureSuite(prompt.version)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white text-[12px] font-medium whitespace-nowrap"
                      >
                        <Play className="w-3 h-3" />
                        {suiteRunning ? 'Running…' : `Run suite (${fixtures.length})`}
                      </button>
                    </div>
                  </div>

                  {showFixtureForm && (
                    <form
                      className="flex flex-wrap items-center gap-2 pt-1"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = fixtureName.trim();
                        if (!trimmed) return;
                        onSaveFixture(prompt.id, trimmed, values);
                        setFixtureName('');
                        setShowFixtureForm(false);
                        onNotify('success', `Saved test fixture "${trimmed}"`);
                      }}
                    >
                      <input
                        type="text"
                        value={fixtureName}
                        onChange={(e) => setFixtureName(e.target.value)}
                        placeholder="Fixture name (e.g. Empty brief edge case)"
                        autoFocus
                        className="flex-1 min-w-[200px] px-2.5 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] text-[var(--text-primary)]"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1 rounded bg-[var(--accent)] text-white text-[12px] font-medium"
                      >
                        Add fixture
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowFixtureForm(false);
                          setFixtureName('');
                        }}
                        className="text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        Cancel
                      </button>
                    </form>
                  )}

                  {fixtures.length > 0 && (
                    <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                      {fixtures.map((fix) => (
                        <div key={fix.id} className="py-1.5 flex items-center justify-between gap-2 text-[12px]">
                          <span className="text-[var(--text-primary)] truncate">{fix.name}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => applyValuesMap(fix.values, `Loaded fixture: ${fix.name}`)}
                              className="text-[var(--accent-text)] hover:underline"
                            >
                              Load
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteFixture(prompt.id, fix.id)}
                              aria-label={`Delete fixture ${fix.name}`}
                              className="text-[var(--text-muted)] hover:text-[var(--danger)]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {suiteProgress && (
                    <p className="text-[12px] text-[var(--accent-text)]">{suiteProgress}</p>
                  )}
                  {suiteError && (
                    <p className="text-[12px] text-[var(--danger)]">{suiteError}</p>
                  )}

                  {latestSuite && !suiteRunning && (
                    <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
                      <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[12px] border-b border-[var(--border-hairline)] tabular-nums">
                        <span className="font-medium text-[var(--text-primary)]">
                          Latest suite (v{latestSuite.version}):{' '}
                          <span
                            className={
                              latestSuite.passRate === 100
                                ? 'text-[var(--success)]'
                                : latestSuite.passRate >= 50
                                  ? 'text-[var(--warning)]'
                                  : 'text-[var(--danger)]'
                            }
                          >
                            {latestSuite.passed}/{latestSuite.total} passed ({latestSuite.passRate}%)
                          </span>
                        </span>
                        <span className="text-[var(--text-muted)]">
                          avg {(latestSuite.avgLatencyMs / 1000).toFixed(2)}s · {latestSuite.model}
                        </span>
                      </div>
                      <div className="divide-y divide-[var(--border-hairline)]">
                        {latestSuite.results.map((r) => {
                          const expanded = expandedFixtureId === `${latestSuite.id}:${r.fixtureId}`;
                          return (
                            <div key={r.fixtureId} className="text-[12px]">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedFixtureId(expanded ? null : `${latestSuite.id}:${r.fixtureId}`)
                                }
                                className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-subtle)]/60"
                              >
                                <span className="min-w-0 truncate">
                                  <span
                                    className={
                                      r.passed ? 'text-[var(--success)] font-medium mr-1.5' : 'text-[var(--danger)] font-medium mr-1.5'
                                    }
                                  >
                                    {r.passed ? '✓ Pass' : '✗ Fail'}
                                  </span>
                                  <span className="text-[var(--text-primary)]">{r.fixtureName}</span>
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)] tabular-nums shrink-0">
                                  {r.latencyMs ? `${(r.latencyMs / 1000).toFixed(2)}s` : '—'}
                                  {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                </span>
                              </button>
                              {expanded && (
                                <div className="px-3 py-2 bg-[var(--bg-canvas)] border-t border-[var(--border-hairline)] space-y-1.5">
                                  {r.error && <p className="text-[var(--danger)]">{r.error}</p>}
                                  {r.checkResults && r.checkResults.length > 0 && (
                                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px]">
                                      {r.checkResults.map((cr) => (
                                        <span
                                          key={cr.checkId}
                                          className={cr.passed ? 'text-[var(--success)]' : 'text-[var(--danger)]'}
                                        >
                                          {cr.passed ? '✓' : '✗'} {cr.label}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                  {r.outputText && (
                                    <div className="max-h-40 overflow-y-auto pt-1">
                                      <MarkdownView content={r.outputText} />
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {rendered.missingFields.length > 0 && (
                  <p className="text-[12px] text-[var(--warning)]">
                    Unfilled required fields: {rendered.missingFields.map((m) => m.label).join(', ')} (placeholders will remain literal until filled).
                  </p>
                )}

                {runError && (
                  <div className="p-3 rounded-lg bg-[var(--danger-soft)] text-[var(--danger)] text-[12.5px] space-y-1">
                    <div className="flex items-center gap-1.5 font-medium">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      {runError.message}
                    </div>
                    {runError.hint && <p className="opacity-90">{runError.hint}</p>}
                  </div>
                )}

                {running && (
                  <div className="p-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] space-y-2 animate-skeleton">
                    <div className="h-3 w-1/3 rounded bg-[var(--border-strong)]" />
                    <div className="h-3 w-full rounded bg-[var(--border-strong)]" />
                    <div className="h-3 w-5/6 rounded bg-[var(--border-strong)]" />
                  </div>
                )}

                {lastOutput && !running && (() => {
                  const badge = getTestBadgeLabel(lastOutput.status, lastOutput.checkResults, lastOutput.rating);
                  const liveRecord = promptTests.find((t) => t.id === lastOutput.id) || lastOutput;
                  return (
                    <div className="rounded-lg border border-[var(--border-hairline)] overflow-hidden">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] text-[12px]">
                        <span className="font-medium text-[var(--text-primary)] tabular-nums">
                          <span
                            className={
                              badge.tone === 'success'
                                ? 'text-[var(--success)]'
                                : badge.tone === 'danger'
                                  ? 'text-[var(--danger)]'
                                  : badge.tone === 'warning'
                                    ? 'text-[var(--warning)]'
                                    : 'text-[var(--text-secondary)]'
                            }
                          >
                            {badge.label}
                          </span>
                          {' · '}
                          {lastOutput.model} · {(lastOutput.latencyMs / 1000).toFixed(2)}s · {lastOutput.outputTokens} est. tokens
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onRateTest(liveRecord.id, liveRecord.rating === 'good' ? undefined : 'good')
                            }
                            aria-label="Mark output as good"
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11.5px] ${
                              liveRecord.rating === 'good'
                                ? 'border-[var(--success)]/40 bg-[var(--success-soft)] text-[var(--success)] font-medium'
                                : 'border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <ThumbsUp className="w-3 h-3" />
                            Good
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRateTest(liveRecord.id, liveRecord.rating === 'needs-work' ? undefined : 'needs-work')
                            }
                            aria-label="Mark output as needs work"
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11.5px] ${
                              liveRecord.rating === 'needs-work'
                                ? 'border-[var(--warning)]/40 bg-[var(--warning-soft)] text-[var(--warning)] font-medium'
                                : 'border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <ThumbsDown className="w-3 h-3" />
                            Needs work
                          </button>
                          <button
                            type="button"
                            onClick={() => flashCopy('output', lastOutput.outputText, 'Response')}
                            className="inline-flex items-center gap-1 text-[var(--accent-text)] font-medium hover:underline"
                          >
                            {copiedId === 'output' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            Copy
                          </button>
                        </div>
                      </div>
                      {lastOutput.checkResults && lastOutput.checkResults.length > 0 && (
                        <div className="px-3.5 py-2 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
                          {lastOutput.checkResults.map((cr) => (
                            <span
                              key={cr.checkId}
                              className={cr.passed ? 'text-[var(--success)]' : 'text-[var(--danger)] font-medium'}
                            >
                              {cr.passed ? '✓' : '✗'} {cr.label} ({cr.detail})
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="p-4 max-h-96 overflow-y-auto bg-[var(--bg-surface)]">
                        <MarkdownView content={lastOutput.outputText} />
                      </div>
                    </div>
                  );
                })()}

                {/* Recent tests */}
                {promptTests.length > 0 && (
                  <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
                    <h3 className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                      Recent test runs ({promptTests.length})
                    </h3>
                    <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
                      {promptTests.slice(0, 5).map((t) => {
                        const b = getTestBadgeLabel(t.status, t.checkResults, t.rating);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => t.outputText && setLastOutput(t)}
                            className="w-full py-2 flex items-center justify-between gap-3 text-left text-[12px] hover:bg-[var(--bg-subtle)]/60 px-1.5 transition-colors"
                          >
                            <span className="min-w-0 truncate text-[var(--text-secondary)]">
                              <span
                                className={
                                  b.tone === 'success'
                                    ? 'font-medium text-[var(--success)]'
                                    : b.tone === 'danger'
                                      ? 'font-medium text-[var(--danger)]'
                                      : b.tone === 'warning'
                                        ? 'font-medium text-[var(--warning)]'
                                        : 'font-medium text-[var(--text-secondary)]'
                                }
                              >
                                {b.label}
                              </span>{' '}
                              · v{t.version} · {t.model}
                              {t.error ? ` — ${t.error}` : ''}
                            </span>
                            <span className="text-[var(--text-muted)] tabular-nums shrink-0">
                              {t.latencyMs ? `${(t.latencyMs / 1000).toFixed(2)}s` : '—'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'send' && (
            <>
              {/* Platform launcher */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                    One-click platform launch
                  </h3>
                  <span className="text-[12px] text-[var(--text-muted)] tabular-nums">
                    {composed.charCount.toLocaleString()} chars · {estimate.inputTokens.toLocaleString()} est. tokens
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PLATFORMS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onChangeDefaultPlatform(p.id)}
                      className={`px-2.5 py-1.5 rounded-md border text-[12px] whitespace-nowrap transition-colors ${
                        defaultPlatform === p.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium'
                          : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>

                {composed.warning && (
                  <p className="text-[12px] text-[var(--warning)] bg-[var(--warning-soft)] px-3 py-2 rounded-lg">
                    {composed.warning}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => flashCopy('composed', composed.textToCopy, 'Full prompt')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  >
                    {copiedId === 'composed' ? <Check className="w-4 h-4 text-[var(--success)]" /> : <Copy className="w-4 h-4" />}
                    Copy rendered prompt
                  </button>
                  <a
                    href={composed.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => void copyToClipboard(composed.textToCopy)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-medium transition-colors"
                  >
                    Open {composed.platform.name}
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* Rendered preview */}
              <div className="space-y-2 pt-3 border-t border-[var(--border-hairline)]">
                <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
                  System instructions
                </h3>
                <pre className="p-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[12px] font-mono whitespace-pre-wrap break-words text-[var(--text-secondary)] max-h-40 overflow-y-auto">
                  {rendered.renderedSystem || '(None)'}
                </pre>
                <h3 className="text-[13px] font-semibold text-[var(--text-primary)] pt-2">
                  Compiled user prompt
                </h3>
                <pre className="p-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[12px] font-mono whitespace-pre-wrap break-words text-[var(--text-primary)] max-h-64 overflow-y-auto">
                  {rendered.rendered}
                </pre>
              </div>

              {/* Platform export bundles */}
              <div className="space-y-2.5 pt-3 border-t border-[var(--border-hairline)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[13.5px] font-semibold text-[var(--text-primary)]">Export bundle</h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => flashCopy('bundle', exportBundles[exportKey], 'Export bundle')}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent-text)] hover:underline"
                    >
                      {copiedId === 'bundle' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const ext = exportKey === 'json' ? 'json' : 'md';
                        downloadTextFile(
                          `${slugifyFilename(prompt.title)}-${exportKey}.${ext}`,
                          exportBundles[exportKey]
                        );
                      }}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['markdown', 'Markdown'],
                      ['customGpt', 'Custom GPT'],
                      ['claudeProject', 'Claude Project'],
                      ['geminiGem', 'Gemini Gem'],
                      ['json', 'JSON'],
                    ] as const
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setExportKey(k)}
                      className={`px-2.5 py-1 rounded-md border text-[12px] whitespace-nowrap ${
                        exportKey === k
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium'
                          : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <pre className="p-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[11.5px] font-mono whitespace-pre-wrap break-words text-[var(--text-secondary)] max-h-44 overflow-y-auto">
                  {exportBundles[exportKey]}
                </pre>
              </div>

              {/* SDK Snippets */}
              <div className="space-y-2.5 pt-3 border-t border-[var(--border-hairline)]">
                <div className="flex items-center justify-between">
                  <h3 className="text-[13.5px] font-semibold text-[var(--text-primary)]">SDK integration snippet</h3>
                  <button
                    type="button"
                    onClick={() => flashCopy('snippet', snippets[snippetKey], 'Snippet')}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent-text)] hover:underline"
                  >
                    {copiedId === 'snippet' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    Copy code
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['gemini-ts', 'Gemini TS'],
                      ['python-gemini', 'Python'],
                      ['openai-ts', 'OpenAI TS'],
                      ['anthropic-ts', 'Anthropic TS'],
                      ['curl', 'cURL'],
                    ] as const
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setSnippetKey(k)}
                      className={`px-2.5 py-1 rounded-md border text-[12px] whitespace-nowrap ${
                        snippetKey === k
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium'
                          : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <pre className="p-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[11.5px] font-mono overflow-x-auto text-[var(--text-primary)] max-h-48">
                  {snippets[snippetKey]}
                </pre>
              </div>
            </>
          )}

          {tab === 'versions' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                  <label className="inline-flex items-center gap-1.5">
                    <span className="text-[var(--text-muted)]">From</span>
                    <select
                      value={verA}
                      onChange={(e) => setVerA(Number(e.target.value))}
                      className="px-2 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] tabular-nums"
                    >
                      {prompt.versions.map((v) => (
                        <option key={v.version} value={v.version}>
                          v{v.version}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <span className="text-[var(--text-muted)]">To</span>
                    <select
                      value={verB}
                      onChange={(e) => setVerB(Number(e.target.value))}
                      className="px-2 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] tabular-nums"
                    >
                      {prompt.versions.map((v) => (
                        <option key={v.version} value={v.version}>
                          v{v.version}
                        </option>
                      ))}
                    </select>
                  </label>
                  {fixtures.length > 0 && (
                    <label className="inline-flex items-center gap-1.5">
                      <span className="text-[var(--text-muted)]">Input</span>
                      <select
                        value={compareFixtureId}
                        onChange={(e) => setCompareFixtureId(e.target.value)}
                        className="px-2 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                      >
                        <option value="">Current form</option>
                        {fixtures.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {fixtures.length > 0 && (
                    <button
                      type="button"
                      disabled={suiteRunning}
                      onClick={() => void runFixtureSuite(verB)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-50 whitespace-nowrap"
                    >
                      <Play className="w-3 h-3" />
                      {suiteRunning ? 'Running…' : `Run suite on v${verB}`}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={comparing || verA === verB}
                    onClick={() => void runCompareVersions()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-50 whitespace-nowrap"
                  >
                    <GitCompare className="w-3.5 h-3.5" />
                    {comparing ? 'Comparing…' : 'Compare A/B via API'}
                  </button>
                </div>
              </div>

              {versionObjA && versionObjB && (
                <DiffViewer
                  oldText={`[System]\n${versionObjA.systemPrompt}\n\n[Prompt]\n${versionObjA.body}`}
                  newText={`[System]\n${versionObjB.systemPrompt}\n\n[Prompt]\n${versionObjB.body}`}
                  oldLabel={`v${versionObjA.version}`}
                  newLabel={`v${versionObjB.version}`}
                />
              )}

              {runError && (
                <div className="p-3 rounded-lg bg-[var(--danger-soft)] text-[var(--danger)] text-[12.5px]">
                  {runError.message}
                </div>
              )}

              {compareResult && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-[var(--border-hairline)] overflow-hidden">
                    <div className="px-3 py-2 bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-primary)] tabular-nums">
                      Version v{versionObjA.version} · {(compareResult.variantA.latencyMs / 1000).toFixed(2)}s · {compareResult.variantA.outputTokens} tok
                    </div>
                    <div className="p-3 max-h-72 overflow-y-auto">
                      <MarkdownView content={compareResult.variantA.outputText} />
                    </div>
                  </div>
                  <div className="rounded-lg border border-[var(--border-hairline)] overflow-hidden">
                    <div className="px-3 py-2 bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-primary)] tabular-nums">
                      Version v{versionObjB.version} · {(compareResult.variantB.latencyMs / 1000).toFixed(2)}s · {compareResult.variantB.outputTokens} tok
                    </div>
                    <div className="p-3 max-h-72 overflow-y-auto">
                      <MarkdownView content={compareResult.variantB.outputText} />
                    </div>
                  </div>
                </div>
              )}

              {/* Version timeline */}
              <div className="pt-2 border-t border-[var(--border-hairline)] space-y-2">
                <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">Version history</h3>
                <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
                  {prompt.versions.map((v) => {
                    const isCurrent = v.version === prompt.version;
                    const suite = latestSuiteByVersion.get(v.version);
                    return (
                      <div key={v.version} className="py-2.5 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-[var(--text-primary)] tabular-nums">
                            <span>v{v.version}</span>
                            {isCurrent && (
                              <span className="text-[11.5px] font-normal text-[var(--accent-text)]">
                                Current
                              </span>
                            )}
                            {suite && (
                              <span
                                className={`text-[11.5px] font-medium ${
                                  suite.passRate === 100
                                    ? 'text-[var(--success)]'
                                    : suite.passRate >= 50
                                      ? 'text-[var(--warning)]'
                                      : 'text-[var(--danger)]'
                                }`}
                              >
                                Suite: {suite.passed}/{suite.total} ({suite.passRate}%)
                              </span>
                            )}
                          </div>
                          <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                            {v.changeNote}
                          </p>
                          <p className="text-[11.5px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                            {new Date(v.createdAt).toLocaleString()}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {fixtures.length > 0 && (
                            <button
                              type="button"
                              disabled={suiteRunning}
                              onClick={() => void runFixtureSuite(v.version)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--border-hairline)] text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-50"
                            >
                              <Play className="w-3 h-3" />
                              Test
                            </button>
                          )}
                          {!isCurrent && (
                            <button
                              type="button"
                              onClick={() => {
                                onRestoreVersion(prompt.id, v.version);
                                onNotify('success', `Restored v${v.version} as new current version`);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] shrink-0"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Restore
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>

      <PromptCardModal
        open={cardOpen}
        prompt={prompt}
        checks={checks}
        folderNames={assignedFolderNames}
        latestSuite={latestSuite}
        onClose={() => setCardOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
}
