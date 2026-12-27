import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Search, Star, X } from 'lucide-react';
import { CATEGORIES } from '../data/index.ts';
import { copyToClipboard } from '../lib/download.ts';
import { buildDefaultValues, renderPrompt } from '../lib/render.ts';
import type { PromptItem } from '../types.ts';

interface QuickPaletteProps {
  open: boolean;
  prompts: PromptItem[];
  favoriteSet: Set<string>;
  recentIds: string[];
  onClose: () => void;
  onSelectPrompt: (prompt: PromptItem) => void;
  onNotify: (kind: 'info' | 'success' | 'warning' | 'error', title: string, message?: string) => void;
}

export function QuickPalette({
  open,
  prompts,
  favoriteSet,
  recentIds,
  onClose,
  onSelectPrompt,
  onNotify,
}: QuickPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  const catName = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of CATEGORIES) map.set(c.id, c.name);
    return map;
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const seen = new Set<string>();
      const out: Array<{ item: PromptItem; reason: string }> = [];
      for (const id of recentIds) {
        const p = prompts.find((x) => x.id === id);
        if (p && !seen.has(p.id)) {
          seen.add(p.id);
          out.push({ item: p, reason: 'Recent' });
        }
      }
      for (const p of prompts) {
        if (favoriteSet.has(p.id) && !seen.has(p.id)) {
          seen.add(p.id);
          out.push({ item: p, reason: 'Saved' });
        }
      }
      for (const p of prompts) {
        if (!seen.has(p.id) && p.categoryId === 'quick-starts') {
          seen.add(p.id);
          out.push({ item: p, reason: 'Starter' });
        }
        if (out.length >= 12) break;
      }
      return out.slice(0, 12);
    }

    return prompts
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.summary.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q)) ||
          (catName.get(p.categoryId) || '').toLowerCase().includes(q)
      )
      .slice(0, 14)
      .map((item) => ({ item, reason: catName.get(item.categoryId) || '' }));
  }, [prompts, query, favoriteSet, recentIds, catName]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  function quickCopy(prompt: PromptItem) {
    const defaults = buildDefaultValues(prompt.variables);
    const rendered = renderPrompt(prompt.body, prompt.systemPrompt, prompt.variables, defaults);
    const full = rendered.renderedSystem
      ? `System instructions:\n${rendered.renderedSystem}\n\n---\n\n${rendered.rendered}`
      : rendered.rendered;
    void copyToClipboard(full).then((ok) => {
      if (ok) {
        setCopiedId(prompt.id);
        onNotify('success', 'Prompt copied', prompt.title);
        setTimeout(() => setCopiedId((p) => (p === prompt.id ? null : p)), 1200);
      }
    });
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      onSelectPrompt(results[activeIndex].item);
      onClose();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-slate-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Quick jump to prompt"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden animate-view-in"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-hairline)]">
          <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a prompt, starter, or favorite…"
            className="flex-1 bg-transparent text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick jump"
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-hairline)]">
          {results.length === 0 ? (
            <div className="p-6 text-center text-[13px] text-[var(--text-muted)]">
              No prompts match “{query}”.
            </div>
          ) : (
            results.map(({ item, reason }, idx) => {
              const active = idx === activeIndex;
              const fav = favoriteSet.has(item.id);
              return (
                <div
                  key={item.id}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`flex items-center justify-between gap-3 px-4 py-2.5 cursor-pointer transition-colors ${
                    active ? 'bg-[var(--bg-subtle)]' : ''
                  }`}
                  onClick={() => {
                    onSelectPrompt(item);
                    onClose();
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {fav && <Star className="w-3.5 h-3.5 text-[var(--warning)] fill-current shrink-0" />}
                      <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                        {item.title}
                      </span>
                    </div>
                    <div className="text-[12px] text-[var(--text-muted)] truncate mt-0.5">
                      {reason ? `${reason} · ` : ''}
                      {item.summary}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      quickCopy(item);
                    }}
                    title="Quick copy prompt"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
                  >
                    {copiedId === item.id ? (
                      <Check className="w-3.5 h-3.5 text-[var(--success)]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    Copy
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 text-[11.5px] text-[var(--text-muted)] flex items-center justify-between">
          <span>↑↓ Navigate · Enter to open</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}
