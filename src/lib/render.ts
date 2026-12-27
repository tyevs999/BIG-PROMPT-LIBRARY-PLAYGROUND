import type { PromptVariable, VariableValue } from '../types.ts';

const PLACEHOLDER_RE = /\{\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}\}/g;

export function findPlaceholders(text = ''): string[] {
  const found = new Set<string>();
  for (const match of String(text).matchAll(PLACEHOLDER_RE)) {
    found.add(match[1]);
  }
  return [...found];
}

export function normalizeValue(value: VariableValue | undefined | null): string {
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean).join(', ');
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value === null || value === undefined) return '';
  return String(value);
}

export interface RenderResult {
  rendered: string;
  renderedSystem: string;
  missingFields: Array<{ key: string; label: string; message: string }>;
  unresolved: string[];
  effectiveValues: Record<string, string>;
}

/**
 * Single-pass template substitution prevents user input containing {{other}}
 * from triggering unintended nested interpolation.
 */
export function renderPrompt(
  body: string,
  systemPrompt: string,
  variables: PromptVariable[],
  values: Record<string, VariableValue>
): RenderResult {
  const missingFields: Array<{ key: string; label: string; message: string }> = [];
  const effectiveValues: Record<string, string> = {};

  for (const variable of variables) {
    const supplied = values[variable.key];
    const hasSupplied =
      supplied !== undefined &&
      supplied !== null &&
      !(typeof supplied === 'string' && !supplied.trim()) &&
      !(Array.isArray(supplied) && supplied.length === 0);

    const raw = hasSupplied ? supplied : variable.default;
    const isEmpty =
      raw === undefined ||
      raw === null ||
      (typeof raw === 'string' && !raw.trim()) ||
      (Array.isArray(raw) && raw.length === 0) ||
      (variable.type === 'checkbox' && raw === false && variable.required);

    if (variable.required && isEmpty) {
      missingFields.push({
        key: variable.key,
        label: variable.label,
        message: `${variable.label} is required.`,
      });
    }

    effectiveValues[variable.key] = normalizeValue(raw);
  }

  for (const [key, val] of Object.entries(values)) {
    if (!(key in effectiveValues) && /^[a-zA-Z][a-zA-Z0-9_]*$/.test(key)) {
      effectiveValues[key] = normalizeValue(val);
    }
  }

  const substitute = (text: string) =>
    String(text || '').replace(PLACEHOLDER_RE, (_full, key: string) => {
      if (key in effectiveValues && effectiveValues[key] !== '') {
        return effectiveValues[key];
      }
      return `{{${key}}}`;
    });

  const rendered = substitute(body);
  const renderedSystem = substitute(systemPrompt);
  const unresolved = [...new Set([...findPlaceholders(rendered), ...findPlaceholders(renderedSystem)])];

  return { rendered, renderedSystem, missingFields, unresolved, effectiveValues };
}

export function buildDefaultValues(variables: PromptVariable[]): Record<string, VariableValue> {
  const out: Record<string, VariableValue> = {};
  for (const v of variables) {
    if (v.default !== undefined) {
      out[v.key] = Array.isArray(v.default) ? [...v.default] : v.default;
    } else if (v.type === 'multiselect') {
      out[v.key] = [];
    } else if (v.type === 'checkbox') {
      out[v.key] = false;
    } else {
      out[v.key] = '';
    }
  }
  return out;
}

export function buildSampleValues(variables: PromptVariable[]): Record<string, VariableValue> {
  const out: Record<string, VariableValue> = {};
  for (const v of variables) {
    if (v.default !== undefined && !(typeof v.default === 'string' && !v.default.trim())) {
      out[v.key] = Array.isArray(v.default) ? [...v.default] : v.default;
    } else if (v.type === 'multiselect') {
      out[v.key] = v.options.slice(0, Math.min(2, v.options.length));
    } else if (v.type === 'select' || v.type === 'dropdown' || v.type === 'radio') {
      out[v.key] = v.options[0] || 'Standard';
    } else if (v.type === 'checkbox') {
      out[v.key] = true;
    } else if (v.type === 'number') {
      out[v.key] = 5;
    } else if (v.placeholder) {
      out[v.key] = v.placeholder.replace(/^e\.g\.\s*/i, '');
    } else {
      out[v.key] =
        v.type === 'textarea'
          ? `Sample context for ${v.label.toLowerCase()} including goals, constraints, and expected outcomes.`
          : `Sample ${v.label.toLowerCase()}`;
    }
  }
  return out;
}
