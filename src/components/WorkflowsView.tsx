import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Download,
  FlaskConical,
  RotateCcw,
} from 'lucide-react';
import { copyToClipboard, downloadTextFile, slugifyFilename } from '../lib/download.ts';
import { buildDefaultValues, buildSampleValues, renderPrompt } from '../lib/render.ts';
import type { PromptItem, VariableValue, WorkflowPack } from '../types.ts';
import type { ApiHealthState } from '../store/useLibraryStore.ts';
import { MarkdownView } from './MarkdownView.tsx';

interface WorkflowsViewProps {
  workflowPacks: WorkflowPack[];
  prompts: PromptItem[];
  apiHealth: ApiHealthState;
  initialPackId?: string | null;
  onNotify: (kind: 'info' | 'success' | 'warning' | 'error', title: string, message?: string) => void;
}

export function WorkflowsView({
  workflowPacks,
  prompts,
  apiHealth,
  initialPackId,
  onNotify,
}: WorkflowsViewProps) {
  const [packId, setPackId] = useState<string>(initialPackId || workflowPacks[0]?.id || '');
  const [stepIndex, setStepIndex] = useState(0);
  const [model, setModel] = useState('gemini-helium');
  const [passPrevious, setPassPrevious] = useState(true);
  const [stepValues, setStepValues] = useState<Record<string, Record<string, VariableValue>>>({});
  const [stepOutputs, setStepOutputs] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (initialPackId && workflowPacks.some((w) => w.id === initialPackId)) {
      setPackId(initialPackId);
      setStepIndex(0);
      setError(null);
    }
  }, [initialPackId, workflowPacks]);

  const pack = useMemo(
    () => workflowPacks.find((w) => w.id === packId) || workflowPacks[0] || null,
    [workflowPacks, packId]
  );

  const steps = useMemo(() => {
    if (!pack) return [];
    return pack.promptIds
      .map((id) => prompts.find((p) => p.id === id))
      .filter((p): p is PromptItem => Boolean(p));
  }, [pack, prompts]);

  const activePrompt = steps[stepIndex] || steps[0] || null;
  const previousPrompt = stepIndex > 0 ? steps[stepIndex - 1] : null;
  const previousOutput = previousPrompt ? stepOutputs[previousPrompt.id] || '' : '';

  useEffect(() => {
    if (!activePrompt) return;
    if (!stepValues[activePrompt.id]) {
      setStepValues((prev) => ({
        ...prev,
        [activePrompt.id]: buildDefaultValues(activePrompt.variables),
      }));
    }
  }, [activePrompt?.id]);

  const currentValues = activePrompt ? stepValues[activePrompt.id] || {} : {};

  const compiled = useMemo(() => {
    if (!activePrompt) return null;
    const base = renderPrompt(
      activePrompt.body,
      activePrompt.systemPrompt,
      activePrompt.variables,
      currentValues
    );
    const contextBlock =
      passPrevious && previousOutput.trim()
        ? `\n\n---\nContext carried over from Step ${stepIndex} (${previousPrompt?.title}):\n${previousOutput.slice(0, 6000)}`
        : '';
    return {
      renderedSystem: base.renderedSystem,
      renderedPrompt: `${base.rendered}${contextBlock}`.trim(),
      fullText: `${base.renderedSystem ? `System instructions:\n${base.renderedSystem}\n\n---\n\n` : ''}${base.rendered}${contextBlock}`.trim(),
    };
  }, [activePrompt, currentValues, passPrevious, previousOutput, stepIndex, previousPrompt?.title]);

  const completedCount = steps.filter((s) => Boolean(stepOutputs[s.id]?.trim())).length;

  function setValue(key: string, val: VariableValue) {
    if (!activePrompt) return;
    setStepValues((prev) => ({
      ...prev,
      [activePrompt.id]: {
        ...(prev[activePrompt.id] || {}),
        [key]: val,
      },
    }));
  }

  function fillSamples() {
    if (!activePrompt) return;
    setStepValues((prev) => ({
      ...prev,
      [activePrompt.id]: buildSampleValues(activePrompt.variables),
    }));
  }

  async function runStep() {
    if (!activePrompt || !compiled) return;
    setError(null);
    setRunning(true);
    try {
      const res = await fetch('/api/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: compiled.renderedPrompt,
          systemPrompt: compiled.renderedSystem,
          model,
          thinkingLevel: 'low',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || 'Step failed to run.');
        return;
      }
      setStepOutputs((prev) => ({ ...prev, [activePrompt.id]: data.outputText || '' }));
      onNotify('success', `Step ${stepIndex + 1} finished`);
    } catch {
      setError('Could not reach the server to run this step.');
    } finally {
      setRunning(false);
    }
  }

  function exportAllOutputs() {
    if (!pack) return;
    const sections = steps.map((s, idx) => {
      const out = stepOutputs[s.id] || '_Not run yet._';
      return `## Step ${idx + 1}: ${s.title}\n\n${out}`;
    });
    const doc = `# ${pack.name}\n\n${pack.description}\n\n${sections.join('\n\n---\n\n')}\n`;
    downloadTextFile(`${slugifyFilename(pack.name)}-workflow.md`, doc, 'text/markdown');
    onNotify('success', 'Downloaded workflow playbook');
  }

  function flashCopy(id: string, text: string, label: string) {
    void copyToClipboard(text).then((ok) => {
      if (ok) {
        setCopiedId(id);
        onNotify('success', `${label} copied`);
        setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 1400);
      }
    });
  }

  if (!pack || !activePrompt || !compiled) {
    return (
      <div className="p-8 text-center text-[14px] text-[var(--text-muted)]">
        No workflow packs configured yet. Create one inside Tools &gt; Admin &amp; Backup.
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-view-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pb-4 border-b border-[var(--border-hairline)]">
        <div className="space-y-1">
          <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
            Workflows
          </h1>
          <p className="text-[14px] text-[var(--text-secondary)]">
            Run a multi-step prompt chain where each step automatically carries the previous result forward.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={pack.id}
            aria-label="Choose workflow"
            onChange={(e) => {
              setPackId(e.target.value);
              setStepIndex(0);
              setError(null);
            }}
            className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-primary)]"
          >
            {workflowPacks.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.promptIds.length} steps)
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={exportAllOutputs}
            disabled={completedCount === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-primary)] disabled:opacity-40 hover:bg-[var(--bg-subtle)] whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export results ({completedCount}/{steps.length})
          </button>
        </div>
      </div>

      {/* Visual step progress */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {steps.map((s, idx) => {
          const active = idx === stepIndex;
          const done = Boolean(stepOutputs[s.id]?.trim());
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setStepIndex(idx);
                setError(null);
              }}
              className={`shrink-0 flex items-center gap-2 px-3 py-2 rounded-lg border text-left transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : done
                    ? 'border-[var(--success)]/40 bg-[var(--success-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <span className="font-mono text-[11.5px] tabular-nums text-[var(--text-muted)]">
                {done ? '✓' : idx + 1}
              </span>
              <span
                className={`text-[12.5px] font-medium whitespace-nowrap ${
                  active ? 'text-[var(--accent-text)]' : 'text-[var(--text-primary)]'
                }`}
              >
                {s.title}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active step workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-6 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11.5px] uppercase tracking-wider text-[var(--text-muted)] tabular-nums">
                Step {stepIndex + 1} of {steps.length}
              </div>
              <h2 className="text-[17px] font-semibold text-[var(--text-primary)] mt-0.5">
                {activePrompt.title}
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)] mt-1">{activePrompt.summary}</p>
            </div>
            <button
              type="button"
              onClick={fillSamples}
              className="text-[12px] font-medium text-[var(--accent-text)] hover:underline whitespace-nowrap shrink-0"
            >
              Fill sample
            </button>
          </div>

          {stepIndex > 0 && (
            <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-[var(--bg-subtle)] text-[12.5px]">
              <span className="text-[var(--text-secondary)]">
                {previousOutput.trim()
                  ? `Carry forward Step ${stepIndex} output (${previousOutput.length.toLocaleString()} chars)`
                  : `Run Step ${stepIndex} first to auto-attach its output`}
              </span>
              <input
                type="checkbox"
                checked={passPrevious}
                onChange={(e) => setPassPrevious(e.target.checked)}
              />
            </label>
          )}

          <div className="space-y-3">
            {activePrompt.variables.map((v) => {
              const val = currentValues[v.key];
              return (
                <div key={v.key} className="space-y-1">
                  <label className="text-[12.5px] font-medium text-[var(--text-primary)]">
                    {v.label}
                    {v.required && <span className="text-[var(--danger)] ml-0.5">*</span>}
                  </label>
                  {v.type === 'textarea' ? (
                    <textarea
                      rows={2}
                      value={String(val ?? '')}
                      placeholder={v.placeholder}
                      onChange={(e) => setValue(v.key, e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)]"
                    />
                  ) : v.type === 'dropdown' || v.type === 'select' ? (
                    <select
                      value={String(val ?? '')}
                      onChange={(e) => setValue(v.key, e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)]"
                    >
                      {v.options.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  ) : v.type === 'radio' ? (
                    <div className="flex flex-wrap gap-1.5">
                      {v.options.map((o) => (
                        <button
                          key={o}
                          type="button"
                          onClick={() => setValue(v.key, o)}
                          className={`px-2.5 py-1 rounded-md border text-[12px] ${
                            val === o
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium'
                              : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {o}
                        </button>
                      ))}
                    </div>
                  ) : v.type === 'multiselect' ? (
                    <div className="flex flex-wrap gap-1.5">
                      {v.options.map((o) => {
                        const list = Array.isArray(val) ? val : [];
                        const checked = list.includes(o);
                        return (
                          <button
                            key={o}
                            type="button"
                            onClick={() =>
                              setValue(
                                v.key,
                                checked ? list.filter((x) => x !== o) : [...list, o]
                              )
                            }
                            className={`px-2.5 py-1 rounded-md border text-[12px] ${
                              checked
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium'
                                : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {o}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={String(val ?? '')}
                      placeholder={v.placeholder}
                      onChange={(e) => setValue(v.key, e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)]"
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-hairline)]">
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="px-2.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[12.5px] text-[var(--text-primary)]"
            >
              {apiHealth.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => flashCopy('wf-in', compiled.fullText, 'Step prompt')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-hairline)] text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                {copiedId === 'wf-in' ? <Check className="w-3.5 h-3.5 text-[var(--success)]" /> : <Copy className="w-3.5 h-3.5" />}
                Copy prompt
              </button>
              <button
                type="button"
                disabled={running}
                onClick={() => void runStep()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-white text-[13px] font-medium whitespace-nowrap"
              >
                <FlaskConical className="w-4 h-4" />
                {running ? 'Running…' : `Run step ${stepIndex + 1}`}
              </button>
            </div>
          </div>
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-[var(--danger-soft)] text-[var(--danger)] text-[12.5px]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}
        </div>

        {/* Step output */}
        <div className="xl:col-span-6 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Step {stepIndex + 1} output
            </h3>
            <div className="flex items-center gap-2">
              {stepOutputs[activePrompt.id] && (
                <>
                  <button
                    type="button"
                    onClick={() => flashCopy('wf-out', stepOutputs[activePrompt.id], 'Step output')}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent-text)] hover:underline"
                  >
                    {copiedId === 'wf-out' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setStepOutputs((prev) => {
                        const copy = { ...prev };
                        delete copy[activePrompt.id];
                        return copy;
                      })
                    }
                    className="inline-flex items-center gap-1 text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Clear
                  </button>
                </>
              )}
            </div>
          </div>

          {stepOutputs[activePrompt.id] ? (
            <>
              <div className="max-h-[420px] overflow-y-auto pr-1">
                <MarkdownView content={stepOutputs[activePrompt.id]} />
              </div>
              {stepIndex < steps.length - 1 && (
                <div className="pt-3 border-t border-[var(--border-hairline)] flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStepIndex((i) => Math.min(steps.length - 1, i + 1))}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-medium"
                  >
                    Use output in Step {stepIndex + 2}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-lg border border-dashed border-[var(--border-strong)] p-8 text-center space-y-2 text-[13px] text-[var(--text-muted)]">
              <p>Run this step to generate its output, or paste a draft result from another tool to feed into the next step.</p>
              <textarea
                rows={4}
                placeholder="Optional: paste an output from ChatGPT / Claude here to carry it into the next step…"
                value={stepOutputs[activePrompt.id] || ''}
                onChange={(e) =>
                  setStepOutputs((prev) => ({ ...prev, [activePrompt.id]: e.target.value }))
                }
                className="w-full mt-2 px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[12.5px] text-[var(--text-primary)] text-left"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
