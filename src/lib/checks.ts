import type { PromptCheck, PromptCheckResult } from '../types.ts';

export function countWords(text: string): number {
  const trimmed = String(text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function evaluateChecks(outputText: string, checks: PromptCheck[]): PromptCheckResult[] {
  const text = String(outputText || '');
  const lower = text.toLowerCase();
  const words = countWords(text);

  return checks.map((check) => {
    switch (check.type) {
      case 'contains': {
        const needle = check.value.trim().toLowerCase();
        const passed = Boolean(needle) && lower.includes(needle);
        return {
          checkId: check.id,
          label: check.label || `Includes "${check.value}"`,
          passed,
          detail: passed ? 'Found in output' : `Missing "${check.value}"`,
        };
      }
      case 'not-contains': {
        const needle = check.value.trim().toLowerCase();
        const passed = Boolean(needle) && !lower.includes(needle);
        return {
          checkId: check.id,
          label: check.label || `Excludes "${check.value}"`,
          passed,
          detail: passed ? 'Not present' : `Found disallowed "${check.value}"`,
        };
      }
      case 'max-words': {
        const limit = Number(check.value) || 300;
        const passed = words <= limit;
        return {
          checkId: check.id,
          label: check.label || `Under ${limit} words`,
          passed,
          detail: `${words} / ${limit} words`,
        };
      }
      case 'valid-json': {
        const cleaned = text
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/, '');
        let passed = false;
        try {
          JSON.parse(cleaned);
          passed = true;
        } catch {
          passed = false;
        }
        return {
          checkId: check.id,
          label: check.label || 'Valid JSON output',
          passed,
          detail: passed ? 'Parsed cleanly' : 'Not valid JSON',
        };
      }
      case 'has-heading': {
        const passed = /^#{1,4}\s+\S+/m.test(text);
        return {
          checkId: check.id,
          label: check.label || 'Uses Markdown headings',
          passed,
          detail: passed ? 'Structured with headings' : 'No Markdown headings found',
        };
      }
      default:
        return { checkId: check.id, label: check.label, passed: true, detail: 'Skipped' };
    }
  });
}

export function getTestBadgeLabel(
  status: 'pass' | 'fail',
  checkResults?: PromptCheckResult[],
  rating?: 'good' | 'needs-work'
): { label: string; tone: 'success' | 'danger' | 'warning' | 'neutral' } {
  if (status === 'fail') {
    if (checkResults && checkResults.some((c) => !c.passed)) {
      return { label: 'Checks failed', tone: 'danger' };
    }
    return { label: 'Run failed', tone: 'danger' };
  }
  if (rating === 'needs-work') {
    return { label: 'Needs work', tone: 'warning' };
  }
  if (checkResults && checkResults.length > 0) {
    const allPassed = checkResults.every((c) => c.passed);
    return allPassed
      ? { label: `Verified (${checkResults.length}/${checkResults.length})`, tone: 'success' }
      : { label: 'Checks failed', tone: 'danger' };
  }
  if (rating === 'good') {
    return { label: 'Approved', tone: 'success' };
  }
  return { label: 'Responded', tone: 'neutral' };
}
