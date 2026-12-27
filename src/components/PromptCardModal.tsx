import { useState } from 'react';
import { Check, Copy, Download, Printer, X } from 'lucide-react';
import { CATEGORIES } from '../data/index.ts';
import { copyToClipboard, downloadTextFile, slugifyFilename } from '../lib/download.ts';
import type { PromptCheck, PromptItem, SuiteRunRecord } from '../types.ts';

interface PromptCardModalProps {
  open: boolean;
  prompt: PromptItem;
  checks: PromptCheck[];
  folderNames: string[];
  latestSuite?: SuiteRunRecord | null;
  onClose: () => void;
  onNotify: (kind: 'info' | 'success' | 'warning' | 'error', title: string, message?: string) => void;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function PromptCardModal({
  open,
  prompt,
  checks,
  folderNames,
  latestSuite,
  onClose,
  onNotify,
}: PromptCardModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const category = CATEGORIES.find((c) => c.id === prompt.categoryId);

  const shareMarkdown = [
    `# ${prompt.title}`,
    `_${category?.name || prompt.categoryId} · v${prompt.version} · ${prompt.complexity}${
      folderNames.length ? ` · Folders: ${folderNames.join(', ')}` : ''
    }_`,
    '',
    prompt.summary,
    latestSuite
      ? `\n**Latest fixture pass rate (v${latestSuite.version}):** ${latestSuite.passed}/${latestSuite.total} (${latestSuite.passRate}%)`
      : '',
    '',
    '## System instructions',
    '```',
    prompt.systemPrompt || '(None)',
    '```',
    '',
    '## Prompt template',
    '```',
    prompt.body,
    '```',
    prompt.variables.length
      ? '\n## Input fields\n' +
        prompt.variables
          .map(
            (v) =>
              `- **${v.label}** (\`{{${v.key}}}\`)${v.required ? ' — required' : ' — optional'}${
                v.options.length ? ` | Choices: ${v.options.join(', ')}` : ''
              }`
          )
          .join('\n')
      : '',
    checks.length
      ? '\n## Output checks\n' + checks.map((c) => `- ${c.label}`).join('\n')
      : '',
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  function downloadHtmlCard() {
    const varsHtml = prompt.variables
      .map(
        (v) =>
          `<tr><td><strong>${escapeHtml(v.label)}</strong><div class="mono">{{${escapeHtml(
            v.key
          )}}}</div></td><td>${escapeHtml(v.type)}${
            v.required ? ' (required)' : ' (optional)'
          }</td><td>${escapeHtml(v.options.length ? v.options.join(', ') : v.placeholder || '—')}</td></tr>`
      )
      .join('');

    const checksHtml = checks.length
      ? `<section><h2>Output checks</h2><ul>${checks
          .map((c) => `<li>${escapeHtml(c.label)}</li>`)
          .join('')}</ul></section>`
      : '';

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(prompt.title)} — Prompt Card</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 32px; }
  .card { max-width: 780px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 32px; }
  .meta { font-size: 12px; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; }
  h1 { margin: 6px 0 8px; font-size: 24px; line-height: 1.25; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.06em; color: #475569; margin: 22px 0 8px; }
  p.summary { color: #334155; font-size: 14px; line-height: 1.5; margin: 0; }
  pre { background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; white-space: pre-wrap; word-break: break-word; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; line-height: 1.55; margin: 0; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  th { font-size: 11px; text-transform: uppercase; color: #64748b; }
  .mono { font-family: ui-monospace, monospace; font-size: 11px; color: #64748b; margin-top: 2px; }
  .suite { margin-top: 12px; font-size: 13px; color: #15803d; font-weight: 600; }
  @media print { body { background: #fff; padding: 0; } .card { border: none; padding: 16px; } }
</style>
</head>
<body>
  <article class="card">
    <div class="meta">${escapeHtml(category?.name || prompt.categoryId)} · v${prompt.version} · ${escapeHtml(prompt.complexity)}${
      folderNames.length ? ` · ${escapeHtml(folderNames.join(' / '))}` : ''
    }</div>
    <h1>${escapeHtml(prompt.title)}</h1>
    <p class="summary">${escapeHtml(prompt.summary)}</p>
    ${
      latestSuite
        ? `<div class="suite">Fixture pass rate (v${latestSuite.version}): ${latestSuite.passed}/${latestSuite.total} (${latestSuite.passRate}%)</div>`
        : ''
    }
    <section><h2>System instructions</h2><pre>${escapeHtml(prompt.systemPrompt || '(None)')}</pre></section>
    <section><h2>Prompt template</h2><pre>${escapeHtml(prompt.body)}</pre></section>
    ${
      prompt.variables.length
        ? `<section><h2>Input fields</h2><table><thead><tr><th>Field</th><th>Type</th><th>Options / Hint</th></tr></thead><tbody>${varsHtml}</tbody></table></section>`
        : ''
    }
    ${checksHtml}
  </article>
</body>
</html>`;
    downloadTextFile(`${slugifyFilename(prompt.title)}-card.html`, html, 'text/html;charset=utf-8');
    onNotify('success', 'Downloaded shareable HTML card');
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Printable prompt card for ${prompt.title}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden animate-view-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Toolbar (hidden when printing) */}
        <div className="print-hide flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60">
          <div className="text-[13.5px] font-semibold text-[var(--text-primary)]">
            Share &amp; Print Prompt Card
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void copyToClipboard(shareMarkdown).then((ok) => {
                  if (ok) {
                    setCopied(true);
                    onNotify('success', 'Shareable Markdown copied');
                    setTimeout(() => setCopied(false), 1500);
                  }
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[var(--success)]" /> : <Copy className="w-3.5 h-3.5" />}
              Copy Markdown
            </button>
            <button
              type="button"
              onClick={downloadHtmlCard}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <Download className="w-3.5 h-3.5" />
              Download HTML
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12.5px] font-medium"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close card preview"
              className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable card surface */}
        <div className="print-card-surface flex-1 overflow-y-auto p-6 sm:p-8 space-y-5 bg-white text-slate-900">
          <div className="space-y-1.5 pb-4 border-b border-slate-200">
            <div className="text-[11.5px] font-medium uppercase tracking-wider text-slate-500">
              {category?.name || prompt.categoryId} · v{prompt.version} · {prompt.complexity}
              {folderNames.length > 0 ? ` · ${folderNames.join(' / ')}` : ''}
            </div>
            <h2 className="text-[22px] font-bold tracking-tight text-slate-900 leading-snug">
              {prompt.title}
            </h2>
            <p className="text-[14px] text-slate-600 leading-relaxed">{prompt.summary}</p>
            {latestSuite && (
              <div className="pt-1 text-[12.5px] font-medium text-emerald-700 tabular-nums">
                Fixture pass rate (v{latestSuite.version}): {latestSuite.passed}/{latestSuite.total} ({latestSuite.passRate}%) · Avg {(latestSuite.avgLatencyMs / 1000).toFixed(2)}s
              </div>
            )}
          </div>

          <section className="space-y-1.5">
            <h3 className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500">
              System instructions
            </h3>
            <pre className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 font-mono text-[12px] leading-relaxed whitespace-pre-wrap break-words text-slate-800">
              {prompt.systemPrompt || '(None)'}
            </pre>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500">
              Prompt template
            </h3>
            <pre className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 font-mono text-[12px] leading-relaxed whitespace-pre-wrap break-words text-slate-900">
              {prompt.body}
            </pre>
          </section>

          {prompt.variables.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500">
                Input fields ({prompt.variables.length})
              </h3>
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-[12.5px] border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Field</th>
                      <th className="px-3 py-2 font-semibold">Type</th>
                      <th className="px-3 py-2 font-semibold">Options / Hint</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {prompt.variables.map((v) => (
                      <tr key={v.key}>
                        <td className="px-3 py-2 align-top">
                          <div className="font-medium text-slate-900">{v.label}</div>
                          <div className="font-mono text-[11px] text-slate-500">{`{{${v.key}}}`}</div>
                        </td>
                        <td className="px-3 py-2 align-top text-slate-600">
                          {v.type}
                          {v.required ? ' (required)' : ' (optional)'}
                        </td>
                        <td className="px-3 py-2 align-top text-slate-600">
                          {v.options.length > 0 ? v.options.join(', ') : v.placeholder || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {checks.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500">
                Output checks
              </h3>
              <ul className="list-disc ml-5 text-[13px] text-slate-700 space-y-1">
                {checks.map((c) => (
                  <li key={c.id}>{c.label}</li>
                ))}
              </ul>
            </section>
          )}

          <footer className="pt-3 border-t border-slate-200 text-[11px] text-slate-400 flex items-center justify-between">
            <span>PromptArchitect · Reusable Prompt Specification</span>
            <span className="tabular-nums">Updated {new Date(prompt.updatedAt).toLocaleDateString()}</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
