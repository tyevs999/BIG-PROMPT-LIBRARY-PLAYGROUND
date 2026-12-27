import { useMemo, useState } from 'react';
import { computeLineDiff } from '../lib/diff.ts';

interface DiffViewerProps {
  oldText: string;
  newText: string;
  oldLabel?: string;
  newLabel?: string;
}

export function DiffViewer({
  oldText,
  newText,
  oldLabel = 'Version A',
  newLabel = 'Version B',
}: DiffViewerProps) {
  const [mode, setMode] = useState<'unified' | 'split'>('unified');
  const diff = useMemo(() => computeLineDiff(oldText, newText), [oldText, newText]);

  const splitRows = useMemo(() => {
    const rows: Array<{
      left?: { num: number | null; text: string; type: 'equal' | 'remove' };
      right?: { num: number | null; text: string; type: 'equal' | 'add' };
    }> = [];
    let i = 0;
    while (i < diff.lines.length) {
      const line = diff.lines[i];
      if (line.type === 'equal') {
        rows.push({
          left: { num: line.oldLine, text: line.text, type: 'equal' },
          right: { num: line.newLine, text: line.text, type: 'equal' },
        });
        i++;
      } else if (line.type === 'remove') {
        const next = diff.lines[i + 1];
        if (next && next.type === 'add') {
          rows.push({
            left: { num: line.oldLine, text: line.text, type: 'remove' },
            right: { num: next.newLine, text: next.text, type: 'add' },
          });
          i += 2;
        } else {
          rows.push({ left: { num: line.oldLine, text: line.text, type: 'remove' } });
          i++;
        }
      } else {
        rows.push({ right: { num: line.newLine, text: line.text, type: 'add' } });
        i++;
      }
    }
    return rows;
  }, [diff.lines]);

  return (
    <div className="rounded-lg border border-[var(--border-hairline)] overflow-hidden bg-[var(--bg-surface)]">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
        <div className="flex items-center gap-3 text-[12px] text-[var(--text-secondary)]">
          <span className="font-medium text-[var(--text-primary)]">
            {oldLabel} → {newLabel}
          </span>
          <span className="font-mono tabular-nums text-[var(--diff-add-text)]">
            +{diff.added}
          </span>
          <span className="font-mono tabular-nums text-[var(--diff-del-text)]">
            -{diff.removed}
          </span>
        </div>
        <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-[11.5px]">
          <button
            type="button"
            onClick={() => setMode('unified')}
            className={`px-2.5 py-1 rounded whitespace-nowrap transition-colors ${
              mode === 'unified'
                ? 'bg-[var(--accent)] text-white font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Unified
          </button>
          <button
            type="button"
            onClick={() => setMode('split')}
            className={`px-2.5 py-1 rounded whitespace-nowrap transition-colors ${
              mode === 'split'
                ? 'bg-[var(--accent)] text-white font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Side by side
          </button>
        </div>
      </div>

      {diff.added === 0 && diff.removed === 0 ? (
        <div className="p-4 text-[13px] text-[var(--text-muted)]">
          No line differences between {oldLabel} and {newLabel}.
        </div>
      ) : mode === 'unified' ? (
        <div className="overflow-x-auto max-h-96 overflow-y-auto font-mono text-[12px] leading-relaxed">
          {diff.lines.map((line, idx) => (
            <div
              key={idx}
              className={`flex min-w-max ${
                line.type === 'add'
                  ? 'bg-[var(--diff-add-bg)] text-[var(--diff-add-text)]'
                  : line.type === 'remove'
                    ? 'bg-[var(--diff-del-bg)] text-[var(--diff-del-text)]'
                    : 'text-[var(--text-secondary)]'
              }`}
            >
              <span className="w-10 shrink-0 select-none text-right pr-2 py-0.5 opacity-60 tabular-nums">
                {line.oldLine ?? ''}
              </span>
              <span className="w-10 shrink-0 select-none text-right pr-2 py-0.5 opacity-60 tabular-nums border-r border-[var(--border-hairline)]">
                {line.newLine ?? ''}
              </span>
              <span className="w-5 shrink-0 select-none text-center py-0.5 opacity-80">
                {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}
              </span>
              <span className="whitespace-pre pr-4 py-0.5">{line.text || ' '}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto max-h-96 overflow-y-auto font-mono text-[12px] leading-relaxed">
          <table className="w-full border-collapse table-fixed min-w-[600px]">
            <tbody>
              {splitRows.map((row, idx) => (
                <tr key={idx} className="align-top">
                  <td
                    className={`w-10 select-none text-right pr-2 py-0.5 tabular-nums opacity-60 border-r border-[var(--border-hairline)] ${
                      row.left?.type === 'remove'
                        ? 'bg-[var(--diff-del-bg)] text-[var(--diff-del-text)]'
                        : ''
                    }`}
                  >
                    {row.left?.num ?? ''}
                  </td>
                  <td
                    className={`w-[calc(50%-2.5rem)] whitespace-pre-wrap break-words px-2.5 py-0.5 border-r border-[var(--border-hairline)] ${
                      row.left?.type === 'remove'
                        ? 'bg-[var(--diff-del-bg)] text-[var(--diff-del-text)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {row.left ? row.left.text || ' ' : ''}
                  </td>
                  <td
                    className={`w-10 select-none text-right pr-2 py-0.5 tabular-nums opacity-60 border-r border-[var(--border-hairline)] ${
                      row.right?.type === 'add'
                        ? 'bg-[var(--diff-add-bg)] text-[var(--diff-add-text)]'
                        : ''
                    }`}
                  >
                    {row.right?.num ?? ''}
                  </td>
                  <td
                    className={`w-[calc(50%-2.5rem)] whitespace-pre-wrap break-words px-2.5 py-0.5 ${
                      row.right?.type === 'add'
                        ? 'bg-[var(--diff-add-bg)] text-[var(--diff-add-text)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {row.right ? row.right.text || ' ' : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
