import { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, FolderDown } from 'lucide-react';
import { copyToClipboard, downloadTextFile, slugifyFilename } from '../lib/download.ts';
import { generateStackFiles, STACK_OPTIONS, type StackId } from '../lib/scaffolds.ts';
import type { PromptItem } from '../types.ts';

interface StacksViewProps {
  prompts: PromptItem[];
  onNotify: (kind: 'info' | 'success' | 'warning' | 'error', title: string, message?: string) => void;
}

export function StacksView({ prompts, onNotify }: StacksViewProps) {
  const [stack, setStack] = useState<StackId>('node-ts');
  const [workspaceName, setWorkspaceName] = useState('prompt-workbench');
  const [selectedPromptId, setSelectedPromptId] = useState<string>(prompts[0]?.id || '');
  const [activeFilePath, setActiveFilePath] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selectedPrompt = useMemo(
    () => prompts.find((p) => p.id === selectedPromptId) || null,
    [prompts, selectedPromptId]
  );

  const stackMeta = useMemo(
    () => STACK_OPTIONS.find((s) => s.id === stack) || STACK_OPTIONS[0],
    [stack]
  );

  const files = useMemo(
    () => generateStackFiles(workspaceName, stack, selectedPrompt),
    [workspaceName, stack, selectedPrompt]
  );

  const activeFile = useMemo(
    () => files.find((f) => f.path === activeFilePath) || files[0],
    [files, activeFilePath]
  );

  function flashCopy(id: string, text: string, label: string) {
    void copyToClipboard(text).then((ok) => {
      if (ok) {
        setCopiedId(id);
        onNotify('success', `${label} copied`);
        setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 1500);
      }
    });
  }

  function downloadBundleJson() {
    const bundle = {
      workspace: workspaceName.trim() || 'prompt-workbench',
      stack,
      setupCommand: stackMeta.setupCommand,
      promptId: selectedPrompt?.id || null,
      generatedAt: new Date().toISOString(),
      files,
    };
    downloadTextFile(
      `${slugifyFilename(workspaceName)}-${stack}-scaffold.json`,
      JSON.stringify(bundle, null, 2),
      'application/json'
    );
    onNotify('success', 'Downloaded complete scaffold bundle');
  }

  return (
    <div className="space-y-6 animate-view-in">
      <div className="pb-4 border-b border-[var(--border-hairline)] space-y-1">
        <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
          Stacks & Scaffolding
        </h1>
        <p className="text-[14px] text-[var(--text-secondary)]">
          Generate clean starter repositories, prompt manifests, and Docker deployment configs ready to run locally or in containers.
        </p>
      </div>

      {/* Config controls */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <label className="block space-y-1">
          <span className="text-[12px] font-medium text-[var(--text-secondary)]">Workspace name</span>
          <input
            type="text"
            value={workspaceName}
            onChange={(e) => setWorkspaceName(e.target.value)}
            placeholder="my-prompt-service"
            className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13.5px] text-[var(--text-primary)]"
          />
        </label>
        <label className="block space-y-1 md:col-span-2">
          <span className="text-[12px] font-medium text-[var(--text-secondary)]">Bind a library prompt into manifest.json</span>
          <select
            value={selectedPromptId}
            onChange={(e) => setSelectedPromptId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13.5px] text-[var(--text-primary)]"
          >
            <option value="">Generic starter prompt</option>
            {prompts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} (v{p.version})
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Stack options */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {STACK_OPTIONS.map((opt) => {
          const active = opt.id === stack;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setStack(opt.id);
                setActiveFilePath('');
              }}
              className={`text-left p-3.5 rounded-xl border transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <div className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                {opt.name}
              </div>
              <div className="text-[11.5px] text-[var(--text-muted)] mt-0.5">{opt.runtime}</div>
              <p className="text-[12px] text-[var(--text-secondary)] mt-2 leading-relaxed">
                {opt.summary}
              </p>
            </button>
          );
        })}
      </div>

      {/* Setup command strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
        <div className="min-w-0">
          <div className="text-[11.5px] uppercase tracking-wider text-[var(--text-muted)]">Quick setup command</div>
          <code className="block font-mono text-[12.5px] text-[var(--text-primary)] mt-0.5 break-all">
            {stackMeta.setupCommand}
          </code>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => flashCopy('setup-cmd', stackMeta.setupCommand, 'Setup command')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-canvas)]"
          >
            {copiedId === 'setup-cmd' ? <Check className="w-3.5 h-3.5 text-[var(--success)]" /> : <Copy className="w-3.5 h-3.5" />}
            Copy command
          </button>
          <button
            type="button"
            onClick={downloadBundleJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12.5px] font-medium whitespace-nowrap"
          >
            <FolderDown className="w-3.5 h-3.5" />
            Download bundle
          </button>
        </div>
      </div>

      {/* File explorer + preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40">
          <div className="px-3.5 py-2.5 border-b border-[var(--border-hairline)] text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Generated files ({files.length})
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {files.map((f) => {
              const selected = activeFile?.path === f.path;
              return (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => setActiveFilePath(f.path)}
                  className={`w-full px-3.5 py-2.5 flex items-center gap-2 text-left text-[12.5px] font-mono transition-colors ${
                    selected
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
                  <span className="truncate">{f.path}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 flex flex-col min-w-0">
          {activeFile && (
            <>
              <div className="px-4 py-2.5 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-subtle)]/30">
                <span className="font-mono text-[12.5px] font-medium text-[var(--text-primary)]">
                  {activeFile.path}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => flashCopy('file-body', activeFile.content, activeFile.path)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  >
                    {copiedId === 'file-body' ? <Check className="w-3.5 h-3.5 text-[var(--success)]" /> : <Copy className="w-3.5 h-3.5" />}
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(activeFile.path.split('/').pop() || 'file.txt', activeFile.content)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                </div>
              </div>
              <pre className="p-4 font-mono text-[12px] leading-relaxed text-[var(--text-primary)] overflow-x-auto max-h-[460px] overflow-y-auto">
                <code>{activeFile.content}</code>
              </pre>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
