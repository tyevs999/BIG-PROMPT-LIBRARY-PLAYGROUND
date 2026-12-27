export interface DiffLine {
  type: 'equal' | 'add' | 'remove';
  text: string;
  oldLine: number | null;
  newLine: number | null;
}

export interface DiffResult {
  lines: DiffLine[];
  added: number;
  removed: number;
  unchanged: number;
}

/**
 * Computes a clean line-by-line LCS diff between two text strings.
 * Handles up to ~800 lines instantaneously with bounded memory.
 */
export function computeLineDiff(oldText: string, newText: string): DiffResult {
  const a = String(oldText || '').split('\n');
  const b = String(newText || '').split('\n');
  const m = a.length;
  const n = b.length;

  // Fallback for very large diffs to avoid O(m*n) allocation spikes
  if (m * n > 250_000) {
    const lines: DiffLine[] = [];
    const maxLen = Math.max(m, n);
    let added = 0;
    let removed = 0;
    let unchanged = 0;
    for (let i = 0; i < maxLen; i++) {
      if (i < m && i < n && a[i] === b[i]) {
        lines.push({ type: 'equal', text: a[i], oldLine: i + 1, newLine: i + 1 });
        unchanged++;
      } else {
        if (i < m) {
          lines.push({ type: 'remove', text: a[i], oldLine: i + 1, newLine: null });
          removed++;
        }
        if (i < n) {
          lines.push({ type: 'add', text: b[i], oldLine: null, newLine: i + 1 });
          added++;
        }
      }
    }
    return { lines, added, removed, unchanged };
  }

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;
  let unchanged = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ type: 'equal', text: a[i], oldLine: i + 1, newLine: j + 1 });
      unchanged++;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'remove', text: a[i], oldLine: i + 1, newLine: null });
      removed++;
      i++;
    } else {
      lines.push({ type: 'add', text: b[j], oldLine: null, newLine: j + 1 });
      added++;
      j++;
    }
  }
  while (i < m) {
    lines.push({ type: 'remove', text: a[i], oldLine: i + 1, newLine: null });
    removed++;
    i++;
  }
  while (j < n) {
    lines.push({ type: 'add', text: b[j], oldLine: null, newLine: j + 1 });
    added++;
    j++;
  }

  return { lines, added, removed, unchanged };
}
