import { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { copyToClipboard, downloadTextFile, slugifyFilename } from '../lib/download.ts';
import {
  buildExportBundles,
  buildIntegrationSnippets,
  compileMasterPrompt,
  type MasterPromptDraft,
} from '../lib/exports.ts';
import type { MasterPromptSpec, PromptItem, PromptVariable, VariableType } from '../types.ts';

interface WizardViewProps {
  prompts: PromptItem[];
  masterPrompts: MasterPromptSpec[];
  onSaveMaster: (
    spec: Omit<MasterPromptSpec, 'id' | 'version' | 'versions' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
    changeNote?: string
  ) => MasterPromptSpec;
  onRestoreMasterVersion: (masterId: string, version: number) => void;
  onDeleteMaster: (masterId: string) => void;
  onNotify: (kind: 'info' | 'success' | 'warning' | 'error', title: string, message?: string) => void;
}

const STEPS = [
  { id: 1, label: 'Role & Audience' },
  { id: 2, label: 'Goal & Success' },
  { id: 3, label: 'Guardrails' },
  { id: 4, label: 'Tone & Format' },
  { id: 5, label: 'Variables' },
  { id: 6, label: 'Compile & Export' },
];

function emptyDraft(): MasterPromptDraft {
  return {
    name: 'Product Strategy Advisor',
    role: 'a senior product strategist with practical B2B SaaS experience',
    audience: 'engineering and product leadership',
    goal: 'turn a rough initiative brief into a crisp decision memo with explicit trade-offs',
    successCriteria: 'decision-makers can choose a direction within five minutes without follow-up meetings',
    tone: 'direct, analytical, and free of buzzwords',
    constraints: [
      'Separate confirmed facts from assumptions.',
      'Highlight the top three risks with concrete mitigations.',
      'Never invent market statistics or competitor pricing.',
    ],
    outputFormat: 'Executive summary, options comparison table, recommended path, and 30-day milestones',
    context: '',
    variables: [
      {
        key: 'initiative_brief',
        label: 'Initiative brief',
        type: 'textarea',
        options: [],
        required: true,
        help: 'Goals, user problem, and constraints.',
        placeholder: 'Describe the initiative...',
      },
      {
        key: 'decision_horizon',
        label: 'Decision horizon',
        type: 'dropdown',
        options: ['This sprint', 'This quarter', 'Annual roadmap'],
        required: true,
        help: '',
        placeholder: '',
      },
    ],
  };
}

export function WizardView({
  prompts,
  masterPrompts,
  onSaveMaster,
  onRestoreMasterVersion,
  onDeleteMaster,
  onNotify,
}: WizardViewProps) {
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<MasterPromptDraft>(() => emptyDraft());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newConstraint, setNewConstraint] = useState('');
  const [changeNote, setChangeNote] = useState('');
  const [snippetTab, setSnippetTab] = useState<'gemini-ts' | 'python-gemini' | 'openai-ts' | 'anthropic-ts' | 'curl'>('gemini-ts');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const compiled = useMemo(() => compileMasterPrompt(draft), [draft]);
  const bundles = useMemo(
    () =>
      buildExportBundles({
        name: draft.name || 'Master Prompt',
        systemPrompt: compiled.compiledSystemPrompt,
        prompt: compiled.compiledMasterPrompt,
        variables: draft.variables,
      }),
    [draft.name, draft.variables, compiled]
  );
  const snippets = useMemo(
    () => buildIntegrationSnippets(compiled.compiledSystemPrompt, compiled.compiledMasterPrompt),
    [compiled]
  );

  const activeSaved = useMemo(
    () => masterPrompts.find((m) => m.id === editingId) || null,
    [masterPrompts, editingId]
  );

  function loadFromLibrary(promptId: string) {
    const src = prompts.find((p) => p.id === promptId);
    if (!src) return;
    setEditingId(null);
    setDraft({
      name: `${src.title} — Master Blueprint`,
      role: `a specialist in ${src.useCase.toLowerCase()}`,
      audience: 'team collaborators reviewing this deliverable',
      goal: src.summary,
      successCriteria: 'accurate, structured output that follows every instruction without filler',
      tone: 'clear, practical, and structured',
      constraints: [
        'Do not fabricate facts, citations, or metrics.',
        'Call out missing information before making recommendations.',
      ],
      outputFormat: 'clear Markdown headings with concise takeaways',
      context: src.systemPrompt,
      variables: JSON.parse(JSON.stringify(src.variables)) as PromptVariable[],
    });
    onNotify('info', `Loaded blueprint from ${src.title}`);
  }

  function loadSavedMaster(m: MasterPromptSpec) {
    setEditingId(m.id);
    setDraft({
      name: m.name,
      role: m.role,
      audience: m.audience,
      goal: m.goal,
      successCriteria: m.successCriteria,
      tone: m.tone,
      constraints: [...m.constraints],
      outputFormat: m.outputFormat,
      context: m.context,
      variables: JSON.parse(JSON.stringify(m.variables)) as PromptVariable[],
    });
    setStep(6);
  }

  function addConstraint() {
    if (!newConstraint.trim()) return;
    setDraft((prev) => ({ ...prev, constraints: [...prev.constraints, newConstraint.trim()] }));
    setNewConstraint('');
  }

  function addVariable() {
    setDraft((prev) => ({
      ...prev,
      variables: [
        ...prev.variables,
        {
          key: `input_${prev.variables.length + 1}`,
          label: `Input ${prev.variables.length + 1}`,
          type: 'text',
          options: [],
          required: true,
          help: '',
          placeholder: '',
        },
      ],
    }));
  }

  function save() {
    const saved = onSaveMaster(
      {
        ...draft,
        compiledSystemPrompt: compiled.compiledSystemPrompt,
        compiledMasterPrompt: compiled.compiledMasterPrompt,
      },
      editingId || undefined,
      changeNote || (editingId ? 'Updated master blueprint' : 'Initial master blueprint')
    );
    setEditingId(saved.id);
    setChangeNote('');
    onNotify('success', `Saved "${saved.name}" (v${saved.version})`);
  }

  function flashCopy(id: string, text: string) {
    void copyToClipboard(text).then((ok) => {
      if (ok) {
        setCopiedId(id);
        setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 1500);
      }
    });
  }

  return (
    <div className="space-y-5 animate-view-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pb-4 border-b border-[var(--border-hairline)]">
        <div className="space-y-1">
          <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
            Master Prompt Wizard
          </h1>
          <p className="text-[14px] text-[var(--text-secondary)]">
            Compose a reusable system + master prompt blueprint in six guided steps, with version control and export bundles.
          </p>
        </div>

        <select
          defaultValue=""
          aria-label="Start from an existing library prompt"
          onChange={(e) => {
            if (e.target.value) loadFromLibrary(e.target.value);
            e.target.value = '';
          }}
          className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-primary)] max-w-xs"
        >
          <option value="">Start from a library prompt…</option>
          {prompts.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </div>

      {/* Stepper bar */}
      <nav aria-label="Wizard steps" className="flex gap-1.5 overflow-x-auto pb-1">
        {STEPS.map((s) => {
          const active = s.id === step;
          const done = s.id < step;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`shrink-0 inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-[12.5px] whitespace-nowrap transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium'
                  : done
                    ? 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="font-mono tabular-nums text-[11.5px]">{s.id}.</span>
              <span>{s.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Main step form */}
        <div className="xl:col-span-7 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
          {step === 1 && (
            <div className="space-y-4">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">Role & Audience</h2>
              <label className="block space-y-1">
                <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">Blueprint name</span>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">Who should the model act as?</span>
                <textarea
                  rows={3}
                  value={draft.role}
                  onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">Who is the target audience?</span>
                <input
                  type="text"
                  value={draft.audience}
                  onChange={(e) => setDraft({ ...draft, audience: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)]"
                />
              </label>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">Goal & Success Criteria</h2>
              <label className="block space-y-1">
                <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">Primary objective</span>
                <textarea
                  rows={3}
                  value={draft.goal}
                  onChange={(e) => setDraft({ ...draft, goal: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">What makes a response successful?</span>
                <textarea
                  rows={3}
                  value={draft.successCriteria}
                  onChange={(e) => setDraft({ ...draft, successCriteria: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">Working context (optional)</span>
                <textarea
                  rows={3}
                  value={draft.context}
                  onChange={(e) => setDraft({ ...draft, context: e.target.value })}
                  placeholder="Domain background, standards, or standing assumptions"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)]"
                />
              </label>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">Guardrails & Constraints</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newConstraint}
                  onChange={(e) => setNewConstraint(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addConstraint();
                    }
                  }}
                  placeholder="Add a rule (e.g. Cite assumptions before recommending)"
                  className="flex-1 px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  onClick={addConstraint}
                  className="px-3.5 py-2 rounded-lg bg-[var(--accent)] text-white text-[13px] font-medium whitespace-nowrap"
                >
                  Add rule
                </button>
              </div>
              <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
                {draft.constraints.map((c, idx) => (
                  <div key={idx} className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[13px] text-[var(--text-secondary)]">{c}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          constraints: prev.constraints.filter((_, i) => i !== idx),
                        }))
                      }
                      aria-label="Remove guardrail"
                      className="text-[var(--text-muted)] hover:text-[var(--danger)] p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">Tone & Output Structure</h2>
              <label className="block space-y-1">
                <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">Tone and voice</span>
                <input
                  type="text"
                  value={draft.tone}
                  onChange={(e) => setDraft({ ...draft, tone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">Output format</span>
                <textarea
                  rows={3}
                  value={draft.outputFormat}
                  onChange={(e) => setDraft({ ...draft, outputFormat: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)]"
                />
              </label>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">Structured Variables</h2>
                <button
                  type="button"
                  onClick={addVariable}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add variable
                </button>
              </div>
              <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
                {draft.variables.map((v, idx) => (
                  <div key={idx} className="py-3 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={v.key}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            variables: prev.variables.map((item, i) =>
                              i === idx ? { ...item, key: e.target.value } : item
                            ),
                          }))
                        }
                        className="sm:col-span-3 px-2.5 py-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] font-mono text-[12px] text-[var(--text-primary)]"
                      />
                      <input
                        type="text"
                        value={v.label}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            variables: prev.variables.map((item, i) =>
                              i === idx ? { ...item, label: e.target.value } : item
                            ),
                          }))
                        }
                        className="sm:col-span-4 px-2.5 py-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[12.5px] text-[var(--text-primary)]"
                      />
                      <select
                        value={v.type}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            variables: prev.variables.map((item, i) =>
                              i === idx ? { ...item, type: e.target.value as VariableType } : item
                            ),
                          }))
                        }
                        className="sm:col-span-3 px-2 py-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[12px] text-[var(--text-primary)]"
                      >
                        <option value="text">Short text</option>
                        <option value="textarea">Multi-line text</option>
                        <option value="dropdown">Dropdown</option>
                        <option value="radio">Radio</option>
                        <option value="multiselect">Multi-select</option>
                        <option value="number">Number</option>
                        <option value="checkbox">Checkbox</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            variables: prev.variables.filter((_, i) => i !== idx),
                          }))
                        }
                        className="sm:col-span-2 justify-self-end p-1 text-[var(--text-muted)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                Save, Export & Integration Snippets
              </h2>
              <div className="flex flex-wrap gap-2 items-center">
                <input
                  type="text"
                  value={changeNote}
                  onChange={(e) => setChangeNote(e.target.value)}
                  placeholder="Optional version note (e.g. Tightened risk rules)"
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  onClick={save}
                  className="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-medium whitespace-nowrap"
                >
                  {editingId ? `Commit v${(activeSaved?.version || 1) + 1}` : 'Save master prompt'}
                </button>
                {editingId && (
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] text-[12.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Save as copy
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--border-hairline)]">
                {(
                  [
                    ['markdown', 'Markdown'],
                    ['customGpt', 'Custom GPT'],
                    ['claudeProject', 'Claude Project'],
                    ['geminiGem', 'Gemini Gem'],
                    ['json', 'JSON'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `${slugifyFilename(draft.name)}-${key}.${key === 'json' ? 'json' : 'md'}`,
                        bundles[key]
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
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
                        onClick={() => setSnippetTab(k)}
                        className={`px-2.5 py-1 rounded-md border text-[12px] ${
                          snippetTab === k
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium'
                            : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => flashCopy('wiz-snip', snippets[snippetTab])}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent-text)] hover:underline"
                  >
                    {copiedId === 'wiz-snip' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    Copy snippet
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)] font-mono text-[11.5px] overflow-x-auto text-[var(--text-primary)] max-h-56">
                  {snippets[snippetTab]}
                </pre>
              </div>
            </div>
          )}

          {/* Step navigation */}
          <div className="flex items-center justify-between pt-4 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              disabled={step <= 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] text-[13px] font-medium text-[var(--text-secondary)] disabled:opacity-40 hover:text-[var(--text-primary)]"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>
            <button
              type="button"
              disabled={step >= 6}
              onClick={() => setStep((s) => Math.min(6, s + 1))}
              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 text-white text-[13px] font-medium"
            >
              Next step
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right live preview + saved list */}
        <div className="xl:col-span-5 space-y-4">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">Live compiled preview</h2>
              <button
                type="button"
                onClick={() =>
                  flashCopy(
                    'wiz-all',
                    `${compiled.compiledSystemPrompt}\n\n---\n\n${compiled.compiledMasterPrompt}`
                  )
                }
                className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent-text)] hover:underline"
              >
                {copiedId === 'wiz-all' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                Copy both
              </button>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] mb-1">System prompt</div>
              <pre className="p-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[11.5px] font-mono whitespace-pre-wrap break-words text-[var(--text-secondary)] max-h-52 overflow-y-auto">
                {compiled.compiledSystemPrompt}
              </pre>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] mb-1">Master prompt</div>
              <pre className="p-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[11.5px] font-mono whitespace-pre-wrap break-words text-[var(--text-primary)] max-h-44 overflow-y-auto">
                {compiled.compiledMasterPrompt}
              </pre>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2.5">
            <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
              Saved master prompts ({masterPrompts.length})
            </h2>
            {masterPrompts.length === 0 ? (
              <p className="text-[12.5px] text-[var(--text-muted)]">
                Complete step 6 to save your first versioned master blueprint.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {masterPrompts.map((m) => (
                  <div key={m.id} className="py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => loadSavedMaster(m)}
                        className="text-left text-[13px] font-medium text-[var(--text-primary)] hover:text-[var(--accent-text)] truncate"
                      >
                        {m.name}
                        <span className="ml-2 font-mono text-[11.5px] text-[var(--text-muted)] tabular-nums">
                          v{m.version}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteMaster(m.id);
                          if (editingId === m.id) setEditingId(null);
                          onNotify('info', 'Deleted master prompt');
                        }}
                        aria-label={`Delete ${m.name}`}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {m.versions.length > 1 && (
                      <div className="flex flex-wrap gap-2 text-[11.5px] text-[var(--text-muted)]">
                        {m.versions.slice(0, 4).map((v) =>
                          v.version === m.version ? null : (
                            <button
                              key={v.version}
                              type="button"
                              onClick={() => {
                                onRestoreMasterVersion(m.id, v.version);
                                onNotify('success', `Restored ${m.name} to v${v.version}`);
                              }}
                              className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Restore v{v.version}
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
