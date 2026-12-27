import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  FlaskConical,
  GitCommitHorizontal,
  Plus,
  Trash2,
} from 'lucide-react';
import { estimatePromptCost } from '../lib/compose.ts';
import { copyToClipboard } from '../lib/download.ts';
import { findPlaceholders, renderPrompt } from '../lib/render.ts';
import type { PlaygroundRun, PromptItem, VariableValue } from '../types.ts';
import type { ApiHealthState, CreatePromptInput, UpdatePromptInput } from '../store/useLibraryStore.ts';
import { DiffViewer } from './DiffViewer.tsx';
import { MarkdownView } from './MarkdownView.tsx';

interface PlaygroundViewProps {
  prompts: PromptItem[];
  runs: PlaygroundRun[];
  apiHealth: ApiHealthState;
  seedPrompt: { prompt: PromptItem; values: Record<string, VariableValue> } | null;
  onConsumeSeed: () => void;
  onAddRun: (run: Omit<PlaygroundRun, 'id'>) => void;
  onClearRuns: () => void;
  onCreatePrompt: (input: CreatePromptInput) => void;
  onUpdatePrompt: (promptId: string, input: UpdatePromptInput) => void;
  onNotify: (kind: 'info' | 'success' | 'warning' | 'error', title: string, message?: string) => void;
}

export function PlaygroundView({
  prompts,
  runs,
  apiHealth,
  seedPrompt,
  onConsumeSeed,
  onAddRun,
  onClearRuns,
  onCreatePrompt,
  onUpdatePrompt,
  onNotify,
}: PlaygroundViewProps) {
  const [loadedPromptId, setLoadedPromptId] = useState<string>('');
  const [title, setTitle] = useState('Scratchpad prompt');
  const [baselineSystem, setBaselineSystem] = useState(
    'You are a careful, domain-informed collaborator. Be accurate, structured, and direct.'
  );
  const [baselineBody, setBaselineBody] = useState(
    'Summarize the key risks, trade-offs, and recommended next steps for:\n\n{{topic}}'
  );
  const [systemPrompt, setSystemPrompt] = useState(baselineSystem);
  const [body, setBody] = useState(baselineBody);
  const [varValues, setVarValues] = useState<Record<string, string>>({ topic: '' });

  // Non-destructive remix modifiers appended at run time
  const [tone, setTone] = useState('default');
  const [verbosity, setVerbosity] = useState('default');
  const [format, setFormat] = useState('default');
  const [strictness, setStrictness] = useState('default');
  const [jsonMode, setJsonMode] = useState(false);

  const [model, setModel] = useState('gemini-helium');
  const [thinkingLevel, setThinkingLevel] = useState('low');
  const [running, setRunning] = useState(false);
  const [showDiff, setShowDiff] = useState(false);
  const [activeRun, setActiveRun] = useState<PlaygroundRun | null>(runs[0] || null);
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [saveNote, setSaveNote] = useState('');

  const loadedPrompt = useMemo(
    () => prompts.find((p) => p.id === loadedPromptId) || null,
    [prompts, loadedPromptId]
  );

  // Hydrate when opened from a PromptDrawer
  useEffect(() => {
    if (!seedPrompt) return;
    const { prompt, values } = seedPrompt;
    setLoadedPromptId(prompt.id);
    setTitle(prompt.title);
    setBaselineSystem(prompt.systemPrompt);
    setBaselineBody(prompt.body);
    setSystemPrompt(prompt.systemPrompt);
    setBody(prompt.body);
    const nextVars: Record<string, string> = {};
    for (const key of findPlaceholders(`${prompt.systemPrompt}\n${prompt.body}`)) {
      const val = values[key];
      nextVars[key] = Array.isArray(val) ? val.join(', ') : val === undefined ? '' : String(val);
    }
    setVarValues(nextVars);
    setShowDiff(false);
    setError(null);
    onConsumeSeed();
  }, [seedPrompt]);

  function loadById(id: string) {
    setLoadedPromptId(id);
    const p = prompts.find((x) => x.id === id);
    if (!p) return;
    setTitle(p.title);
    setBaselineSystem(p.systemPrompt);
    setBaselineBody(p.body);
    setSystemPrompt(p.systemPrompt);
    setBody(p.body);
    const nextVars: Record<string, string> = {};
    for (const key of findPlaceholders(`${p.systemPrompt}\n${p.body}`)) {
      nextVars[key] = '';
    }
    setVarValues(nextVars);
    setShowDiff(false);
    setError(null);
  }

  const placeholders = useMemo(
    () => findPlaceholders(`${systemPrompt}\n${body}`),
    [systemPrompt, body]
  );

  const remixDirectives = useMemo(() => {
    const lines: string[] = [];
    if (tone !== 'default') lines.push(`Tone: ${tone}.`);
    if (verbosity !== 'default') lines.push(`Length: ${verbosity}.`);
    if (format !== 'default') lines.push(`Output format: ${format}.`);
    if (strictness === 'strict') {
      lines.push('Evidence rule: Flag missing facts explicitly and make zero unsupported assumptions.');
    } else if (strictness === 'exploratory') {
      lines.push('Exploration rule: Offer diverse, creative alternatives alongside the primary recommendation.');
    }
    if (jsonMode) lines.push('Return valid JSON only with no markdown fences.');
    return lines;
  }, [tone, verbosity, format, strictness, jsonMode]);

  const effectiveRender = useMemo(() => {
    const typedValues: Record<string, VariableValue> = {};
    for (const key of placeholders) {
      typedValues[key] = varValues[key] ?? '';
    }
    const base = renderPrompt(body, systemPrompt, [], typedValues);
    const remixedSystem =
      remixDirectives.length > 0
        ? `${base.renderedSystem}\n\nAdditional directives:\n${remixDirectives.map((d) => `- ${d}`).join('\n')}`
        : base.renderedSystem;
    return {
      renderedSystem: remixedSystem.trim(),
      renderedPrompt: base.rendered.trim(),
      unresolved: base.unresolved,
    };
  }, [body, systemPrompt, placeholders, varValues, remixDirectives]);

  const estimate = useMemo(
    () => estimatePromptCost(effectiveRender.renderedSystem, effectiveRender.renderedPrompt, model),
    [effectiveRender, model]
  );

  const hasDiff = baselineSystem !== systemPrompt || baselineBody !== body;

  async function runLive() {
    if (!effectiveRender.renderedPrompt) {
      setError({ message: 'Add prompt text before running a test.' });
      return;
    }
    setError(null);
    setRunning(true);
    try {
      const res = await fetch('/api/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: effectiveRender.renderedPrompt,
          systemPrompt: effectiveRender.renderedSystem,
          model,
          thinkingLevel,
          jsonMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error?.message || 'Playground request failed.';
        const hint = data?.error?.hint;
        setError({ message: msg, hint });
        onAddRun({
          promptId: loadedPrompt?.id,
          title,
          mode: 'live',
          model,
          thinkingLevel,
          systemPrompt: effectiveRender.renderedSystem,
          renderedPrompt: effectiveRender.renderedPrompt,
          outputText: '',
          latencyMs: 0,
          inputTokens: estimate.inputTokens,
          outputTokens: 0,
          estimatedCostUsd: 0,
          status: 'error',
          error: msg,
          createdAt: new Date().toISOString(),
        });
        return;
      }

      const runData: Omit<PlaygroundRun, 'id'> = {
        promptId: loadedPrompt?.id,
        title,
        mode: 'live',
        model: data.model || model,
        thinkingLevel: data.thinkingLevel || thinkingLevel,
        systemPrompt: effectiveRender.renderedSystem,
        renderedPrompt: effectiveRender.renderedPrompt,
        outputText: data.outputText || '',
        latencyMs: data.latencyMs || 0,
        inputTokens: data.inputTokens || 0,
        outputTokens: data.outputTokens || 0,
        estimatedCostUsd: data.estimatedCostUsd || 0,
        status: 'success',
        createdAt: data.testedAt || new Date().toISOString(),
      };
      onAddRun(runData);
      setActiveRun({ ...runData, id: 'latest' });
      onNotify('success', 'Sandbox run complete', `${(runData.latencyMs / 1000).toFixed(2)}s`);
    } catch {
      setError({ message: 'Unable to reach the test server.' });
    } finally {
      setRunning(false);
    }
  }

  function runDryPreview() {
    setError(null);
    const previewRun: Omit<PlaygroundRun, 'id'> = {
      promptId: loadedPrompt?.id,
      title,
      mode: 'dry-run',
      model,
      thinkingLevel,
      systemPrompt: effectiveRender.renderedSystem,
      renderedPrompt: effectiveRender.renderedPrompt,
      outputText: `### Compiled System Instructions\n\n\`\`\`\n${effectiveRender.renderedSystem || '(none)'}\n\`\`\`\n\n### Compiled User Prompt\n\n\`\`\`\n${effectiveRender.renderedPrompt}\n\`\`\``,
      latencyMs: 0,
      inputTokens: estimate.inputTokens,
      outputTokens: 0,
      estimatedCostUsd: estimate.estimatedCostUsd,
      status: 'rendered',
      createdAt: new Date().toISOString(),
    };
    onAddRun(previewRun);
    setActiveRun({ ...previewRun, id: 'dry' });
  }

  function saveAsCustom() {
    const vars = placeholders.map((key) => ({
      key,
      label: key.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()),
      type: 'textarea' as const,
      options: [],
      required: true,
      help: '',
      placeholder: `Enter ${key}`,
    }));
    onCreatePrompt({
      categoryId: loadedPrompt?.categoryId || 'software-dev',
      title: loadedPrompt ? `${title} (Sandbox)` : title,
      summary: 'Saved from Playground sandbox session.',
      systemPrompt: effectiveRender.renderedSystem,
      body,
      variables: vars,
      tags: ['playground'],
      complexity: loadedPrompt?.complexity || 'intermediate',
      useCase: loadedPrompt?.useCase || 'Sandbox experiment',
    });
    onNotify('success', 'Saved as custom prompt');
  }

  function commitNewVersion() {
    if (!loadedPrompt) return;
    onUpdatePrompt(loadedPrompt.id, {
      categoryId: loadedPrompt.categoryId,
      title: loadedPrompt.title,
      summary: loadedPrompt.summary,
      systemPrompt,
      body,
      variables: loadedPrompt.variables,
      tags: loadedPrompt.tags,
      complexity: loadedPrompt.complexity,
      useCase: loadedPrompt.useCase,
      changeNote: saveNote.trim() || 'Updated from Playground sandbox',
    });
    setBaselineSystem(systemPrompt);
    setBaselineBody(body);
    setSaveNote('');
    onNotify('success', `Committed v${loadedPrompt.version + 1} to ${loadedPrompt.title}`);
  }

  return (
    <div className="space-y-5 animate-view-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pb-4 border-b border-[var(--border-hairline)]">
        <div className="space-y-1">
          <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
            Playground & Sandbox
          </h1>
          <p className="text-[14px] text-[var(--text-secondary)]">
            Experiment with system instructions, remix tone non-destructively, inspect diffs, and test live against Gemini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={loadedPromptId}
            aria-label="Load a library prompt"
            onChange={(e) => loadById(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-primary)] max-w-xs"
          >
            <option value="">Load prompt from library…</option>
            {prompts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} (v{p.version})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowDiff((v) => !v)}
            disabled={!hasDiff}
            className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 whitespace-nowrap"
          >
            {showDiff ? 'Hide diff' : 'Diff vs baseline'}
          </button>
        </div>
      </div>

      {showDiff && (
        <DiffViewer
          oldText={`[System]\n${baselineSystem}\n\n[Prompt]\n${baselineBody}`}
          newText={`[System]\n${systemPrompt}\n\n[Prompt]\n${body}`}
          oldLabel="Baseline"
          newLabel="Current edit"
        />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left editor column */}
        <div className="xl:col-span-7 space-y-4">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-4">
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-[var(--text-muted)]">Session title</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13.5px] font-medium text-[var(--text-primary)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-[var(--text-muted)]">System instructions</span>
              <textarea
                rows={4}
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] font-mono text-[12.5px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-[var(--text-muted)]">User prompt template</span>
              <textarea
                rows={8}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] font-mono text-[12.5px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>

            {placeholders.length > 0 && (
              <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2.5">
                <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                  Detected variables ({placeholders.length})
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {placeholders.map((key) => (
                    <label key={key} className="block space-y-1">
                      <span className="font-mono text-[11.5px] text-[var(--text-muted)]">{`{{${key}}}`}</span>
                      <input
                        type="text"
                        value={varValues[key] ?? ''}
                        onChange={(e) => setVarValues((prev) => ({ ...prev, [key]: e.target.value }))}
                        placeholder={`Value for ${key}`}
                        className="w-full px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[12.5px] text-[var(--text-primary)]"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Non-destructive remix modifiers */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                Non-destructive remix controls
              </h2>
              <label className="inline-flex items-center gap-1.5 text-[12.5px] text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={jsonMode}
                  onChange={(e) => setJsonMode(e.target.checked)}
                />
                JSON output mode
              </label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[11.5px] text-[var(--text-muted)]">Tone</span>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[12.5px] text-[var(--text-primary)]"
                >
                  <option value="default">Default</option>
                  <option value="direct and executive">Executive</option>
                  <option value="technical and precise">Technical</option>
                  <option value="warm and plain-language">Plain-language</option>
                  <option value="skeptical reviewer">Critical</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[11.5px] text-[var(--text-muted)]">Verbosity</span>
                <select
                  value={verbosity}
                  onChange={(e) => setVerbosity(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[12.5px] text-[var(--text-primary)]"
                >
                  <option value="default">Default</option>
                  <option value="concise (under 150 words)">Concise</option>
                  <option value="balanced with clear headings">Balanced</option>
                  <option value="thorough with examples">Thorough</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[11.5px] text-[var(--text-muted)]">Format</span>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[12.5px] text-[var(--text-primary)]"
                >
                  <option value="default">Default</option>
                  <option value="bulleted action plan">Action list</option>
                  <option value="Markdown comparison table">Table</option>
                  <option value="brief memo">Memo</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[11.5px] text-[var(--text-muted)]">Strictness</span>
                <select
                  value={strictness}
                  onChange={(e) => setStrictness(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[12.5px] text-[var(--text-primary)]"
                >
                  <option value="default">Standard</option>
                  <option value="strict">Strict evidence</option>
                  <option value="exploratory">Exploratory</option>
                </select>
              </label>
            </div>
          </div>

          {/* Save actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={saveAsCustom}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <Plus className="w-4 h-4" />
              Save as new custom prompt
            </button>
            {loadedPrompt && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={saveNote}
                  onChange={(e) => setSaveNote(e.target.value)}
                  placeholder="Change note for new version"
                  className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12.5px] text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  onClick={commitNewVersion}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent-text)] text-[13px] font-medium hover:opacity-90 whitespace-nowrap"
                >
                  <GitCommitHorizontal className="w-4 h-4" />
                  Commit v{loadedPrompt.version + 1}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right execution & history column */}
        <div className="xl:col-span-5 space-y-4">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[11.5px] text-[var(--text-muted)]">Model</span>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[12.5px] text-[var(--text-primary)]"
                >
                  {apiHealth.models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[11.5px] text-[var(--text-muted)]">Thinking level</span>
                <select
                  value={thinkingLevel}
                  onChange={(e) => setThinkingLevel(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[12.5px] text-[var(--text-primary)]"
                >
                  <option value="minimal">Minimal</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </label>
            </div>

            <div className="text-[12px] text-[var(--text-muted)] tabular-nums">
              Est. {estimate.inputTokens.toLocaleString()} input tokens · ~${estimate.estimatedCostUsd.toFixed(5)} per run
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={running}
                onClick={() => void runLive()}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-white text-[13px] font-medium whitespace-nowrap"
              >
                <FlaskConical className="w-4 h-4" />
                {running ? 'Running…' : 'Run live test'}
              </button>
              <button
                type="button"
                onClick={runDryPreview}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-hairline)] text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] whitespace-nowrap"
              >
                <Eye className="w-4 h-4" />
                Dry-run preview
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-[var(--danger-soft)] text-[var(--danger)] text-[12.5px] space-y-1">
                <div className="flex items-center gap-1.5 font-medium">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {error.message}
                </div>
                {error.hint && <p>{error.hint}</p>}
              </div>
            )}

            {activeRun && (
              <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="text-[var(--text-muted)] tabular-nums">
                    {activeRun.mode === 'dry-run'
                      ? 'Dry-run preview'
                      : `${activeRun.model} · ${(activeRun.latencyMs / 1000).toFixed(2)}s · ${activeRun.outputTokens} tok`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void copyToClipboard(activeRun.outputText);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                    className="inline-flex items-center gap-1 text-[var(--accent-text)] font-medium hover:underline"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    Copy
                  </button>
                </div>
                <div className="max-h-[420px] overflow-y-auto pr-1">
                  <MarkdownView content={activeRun.outputText} />
                </div>
              </div>
            )}
          </div>

          {/* History list */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-[var(--text-primary)]">
                Run history ({runs.length})
              </h2>
              {runs.length > 0 && (
                <button
                  type="button"
                  onClick={onClearRuns}
                  className="inline-flex items-center gap-1 text-[12px] text-[var(--text-muted)] hover:text-[var(--danger)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
              )}
            </div>
            {runs.length === 0 ? (
              <p className="text-[12.5px] text-[var(--text-muted)]">
                No sandbox runs yet. Click Run live test or Dry-run preview.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)] max-h-60 overflow-y-auto">
                {runs.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => r.outputText && setActiveRun(r)}
                    className="w-full py-2 flex items-center justify-between gap-2 text-left text-[12px] hover:bg-[var(--bg-subtle)]/60 px-1.5 rounded"
                  >
                    <span className="min-w-0 truncate text-[var(--text-secondary)]">
                      <span
                        className={
                          r.status === 'success'
                            ? 'text-[var(--success)] font-medium'
                            : r.status === 'error'
                              ? 'text-[var(--danger)] font-medium'
                              : 'text-[var(--accent-text)] font-medium'
                        }
                      >
                        {r.mode === 'dry-run' ? 'Preview' : r.status}
                      </span>{' '}
                      · {r.title}
                    </span>
                    <span className="text-[var(--text-muted)] tabular-nums shrink-0">
                      {r.latencyMs ? `${(r.latencyMs / 1000).toFixed(1)}s` : '—'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
