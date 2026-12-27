import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, X, AlertCircle } from 'lucide-react';
import { CATEGORIES } from '../data/index.ts';
import { findPlaceholders } from '../lib/render.ts';
import type { Complexity, PromptItem, PromptVariable, VariableType } from '../types.ts';
import type { CreatePromptInput, UpdatePromptInput } from '../store/useLibraryStore.ts';

interface PromptEditorModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialPrompt?: PromptItem | null;
  onClose: () => void;
  onCreate: (input: CreatePromptInput) => void;
  onUpdate: (promptId: string, input: UpdatePromptInput) => void;
}

const VARIABLE_TYPES: Array<{ value: VariableType; label: string }> = [
  { value: 'text', label: 'Short text' },
  { value: 'textarea', label: 'Multi-line text' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'radio', label: 'Radio choices' },
  { value: 'multiselect', label: 'Multi-select' },
  { value: 'number', label: 'Number' },
  { value: 'checkbox', label: 'Checkbox' },
];

export function PromptEditorModal({
  open,
  mode,
  initialPrompt,
  onClose,
  onCreate,
  onUpdate,
}: PromptEditorModalProps) {
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [categoryId, setCategoryId] = useState(CATEGORIES[0].id);
  const [complexity, setComplexity] = useState<Complexity>('intermediate');
  const [useCase, setUseCase] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [body, setBody] = useState('');
  const [changeNote, setChangeNote] = useState('');
  const [variables, setVariables] = useState<PromptVariable[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (mode === 'edit' && initialPrompt) {
      setTitle(initialPrompt.title);
      setSummary(initialPrompt.summary);
      setCategoryId(initialPrompt.categoryId);
      setComplexity(initialPrompt.complexity);
      setUseCase(initialPrompt.useCase);
      setTagsRaw(initialPrompt.tags.join(', '));
      setSystemPrompt(initialPrompt.systemPrompt);
      setBody(initialPrompt.body);
      setVariables(JSON.parse(JSON.stringify(initialPrompt.variables)) as PromptVariable[]);
      setChangeNote('');
    } else {
      setTitle('');
      setSummary('');
      setCategoryId(CATEGORIES[0].id);
      setComplexity('intermediate');
      setUseCase('');
      setTagsRaw('');
      setSystemPrompt('You are a careful, domain-informed collaborator. Be accurate, structured, and direct.');
      setBody('Analyze the request below and deliver a structured result.\n\nContext: {{context}}');
      setVariables([
        {
          key: 'context',
          label: 'Context',
          type: 'textarea',
          options: [],
          required: true,
          help: 'Provide the core details or source material.',
          placeholder: 'Paste relevant context here...',
        },
      ]);
      setChangeNote('Initial version');
    }
  }, [open, mode, initialPrompt]);

  const detectedPlaceholders = useMemo(
    () => [...new Set([...findPlaceholders(body), ...findPlaceholders(systemPrompt)])],
    [body, systemPrompt]
  );

  const undeclaredPlaceholders = useMemo(() => {
    const keys = new Set(variables.map((v) => v.key.trim()));
    return detectedPlaceholders.filter((p) => !keys.has(p));
  }, [detectedPlaceholders, variables]);

  if (!open) return null;

  function addVariable(presetKey = '') {
    const key = presetKey || `field_${variables.length + 1}`;
    setVariables((prev) => [
      ...prev,
      {
        key,
        label: presetKey ? presetKey.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()) : `Field ${prev.length + 1}`,
        type: 'text',
        options: [],
        required: true,
        help: '',
        placeholder: '',
      },
    ]);
  }

  function updateVar(idx: number, patch: Partial<PromptVariable>) {
    setVariables((prev) => prev.map((v, i) => (i === idx ? { ...v, ...patch } : v)));
  }

  function removeVar(idx: number) {
    setVariables((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError('Give your prompt a clear title.');
      return;
    }
    if (!body.trim()) {
      setError('Prompt body cannot be empty.');
      return;
    }
    const cleanVars = variables
      .map((v) => ({
        ...v,
        key: v.key.trim().replace(/[^a-zA-Z0-9_]/g, '_'),
        label: v.label.trim() || v.key.trim(),
        options: v.options.map((o) => o.trim()).filter(Boolean),
      }))
      .filter((v) => v.key.length > 0 && /^[a-zA-Z]/.test(v.key));

    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    const payload: CreatePromptInput = {
      title: title.trim(),
      summary: summary.trim() || title.trim(),
      categoryId,
      complexity,
      useCase: useCase.trim() || 'Reusable prompt template',
      tags,
      systemPrompt,
      body,
      variables: cleanVars,
    };

    if (mode === 'edit' && initialPrompt) {
      onUpdate(initialPrompt.id, {
        ...payload,
        changeNote: changeNote.trim() || `Updated to v${initialPrompt.version + 1}`,
      });
    } else {
      onCreate(payload);
    }
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prompt-editor-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl animate-view-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-hairline)]">
          <div>
            <h2 id="prompt-editor-title" className="text-[16px] font-semibold text-[var(--text-primary)]">
              {mode === 'edit'
                ? `Save new version — ${initialPrompt?.title} (v${(initialPrompt?.version ?? 0) + 1})`
                : 'New prompt template'}
            </h2>
            <p className="text-[12.5px] text-[var(--text-muted)] mt-0.5">
              Use <code className="font-mono text-[11.5px]">{'{{variable_name}}'}</code> placeholders to generate structured intake fields.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-[var(--danger-soft)] text-[var(--danger)] text-[13px]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-[var(--text-secondary)]">Title *</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. API Contract Reviewer"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-[var(--text-secondary)]">Category</span>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">Summary</span>
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="One-line explanation of what this prompt delivers"
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-[var(--text-secondary)]">Complexity</span>
              <select
                value={complexity}
                onChange={(e) => setComplexity(e.target.value as Complexity)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-[var(--text-secondary)]">Use case</span>
              <input
                type="text"
                value={useCase}
                onChange={(e) => setUseCase(e.target.value)}
                placeholder="e.g. Pull request review"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-[var(--text-secondary)]">Tags (comma-separated)</span>
              <input
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="api, review, backend"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">System instructions</span>
            <textarea
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] font-mono text-[12.5px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">Prompt template *</span>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={7}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] font-mono text-[12.5px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          {undeclaredPlaceholders.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-[var(--warning-soft)] text-[var(--warning)] text-[12.5px]">
              <span>
                Detected placeholders without form fields:{' '}
                <span className="font-mono">{undeclaredPlaceholders.map((p) => `{{${p}}}`).join(', ')}</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {undeclaredPlaceholders.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => addVariable(p)}
                    className="px-2 py-0.5 rounded border border-current text-[11.5px] font-medium hover:opacity-80"
                  >
                    + Add {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Structured variable schema builder */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--border-hairline)]">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                Input variables ({variables.length})
              </span>
              <button
                type="button"
                onClick={() => addVariable()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <Plus className="w-3.5 h-3.5" />
                Add field
              </button>
            </div>

            {variables.length === 0 ? (
              <p className="text-[12.5px] text-[var(--text-muted)]">
                No intake variables configured. Users will send the template as-is.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-lg">
                {variables.map((v, idx) => {
                  const needsOptions = v.type === 'dropdown' || v.type === 'select' || v.type === 'radio' || v.type === 'multiselect';
                  return (
                    <div key={idx} className="p-3 space-y-2 bg-[var(--bg-canvas)]/50">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          value={v.key}
                          onChange={(e) => updateVar(idx, { key: e.target.value })}
                          placeholder="variable_key"
                          className="sm:col-span-3 px-2.5 py-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono text-[12px] text-[var(--text-primary)]"
                        />
                        <input
                          type="text"
                          value={v.label}
                          onChange={(e) => updateVar(idx, { label: e.target.value })}
                          placeholder="Field label"
                          className="sm:col-span-4 px-2.5 py-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12.5px] text-[var(--text-primary)]"
                        />
                        <select
                          value={v.type}
                          onChange={(e) => updateVar(idx, { type: e.target.value as VariableType })}
                          className="sm:col-span-3 px-2 py-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] text-[var(--text-primary)]"
                        >
                          {VARIABLE_TYPES.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                        <div className="sm:col-span-2 flex items-center justify-end gap-2">
                          <label className="inline-flex items-center gap-1 text-[11.5px] text-[var(--text-secondary)]">
                            <input
                              type="checkbox"
                              checked={v.required}
                              onChange={(e) => updateVar(idx, { required: e.target.checked })}
                            />
                            Req
                          </label>
                          <button
                            type="button"
                            onClick={() => removeVar(idx)}
                            aria-label="Remove variable"
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--danger)]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {needsOptions ? (
                        <input
                          type="text"
                          value={v.options.join(', ')}
                          onChange={(e) =>
                            updateVar(idx, {
                              options: e.target.value.split(',').map((o) => o.trim()),
                            })
                          }
                          placeholder="Options separated by commas (e.g. Concise, Detailed, Executive)"
                          className="w-full px-2.5 py-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] text-[var(--text-primary)]"
                        />
                      ) : (
                        <input
                          type="text"
                          value={v.placeholder}
                          onChange={(e) => updateVar(idx, { placeholder: e.target.value })}
                          placeholder="Placeholder hint for this field"
                          className="w-full px-2.5 py-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] text-[var(--text-primary)]"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {mode === 'edit' && (
            <label className="block space-y-1 pt-2 border-t border-[var(--border-hairline)]">
              <span className="text-[12px] font-medium text-[var(--text-secondary)]">Version change note</span>
              <input
                type="text"
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder="Summarize what changed in this version"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
          )}
        </form>

        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={(e) => handleSubmit(e)}
            className="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-medium transition-colors"
          >
            {mode === 'edit' ? `Commit v${(initialPrompt?.version ?? 0) + 1}` : 'Save prompt'}
          </button>
        </div>
      </div>
    </div>
  );
}
