export interface SafetyFinding {
  type: string;
  severity: 'low' | 'medium' | 'high';
  label: string;
  source: 'prompt' | 'variable';
  sample: string;
}

export interface SafetyReport {
  findings: SafetyFinding[];
  hasWarnings: boolean;
  hasHighSeverity: boolean;
  summary: string;
}

const SECRET_RULES = [
  {
    type: 'api_key',
    severity: 'high' as const,
    label: 'Possible API key or access token',
    re: /\b(?:sk-[A-Za-z0-9_-]{16,}|sk-ant-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{30,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|xox[baprs]-[A-Za-z0-9-]{20,}|AKIA[0-9A-Z]{16})\b/g,
  },
  {
    type: 'private_key',
    severity: 'high' as const,
    label: 'Private key block',
    re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g,
  },
  {
    type: 'bearer',
    severity: 'high' as const,
    label: 'Bearer authorization token',
    re: /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/gi,
  },
  {
    type: 'password',
    severity: 'medium' as const,
    label: 'Inline credential assignment',
    re: /\b(?:password|passwd|secret|api[_-]?key)\s*[:=]\s*["']?[^\s"']{8,}/gi,
  },
];

const PII_RULES = [
  {
    type: 'email',
    severity: 'low' as const,
    label: 'Email address',
    re: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
  },
  {
    type: 'ssn',
    severity: 'medium' as const,
    label: 'Possible ID number',
    re: /\b\d{3}-\d{2}-\d{4}\b/g,
  },
  {
    type: 'phone',
    severity: 'low' as const,
    label: 'Phone number',
    re: /\b(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g,
  },
];

const INJECTION_RULES = [
  {
    type: 'injection',
    severity: 'medium' as const,
    label: 'Override phrasing in input',
    re: /\b(?:ignore|disregard|override|forget)\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions|rules|prompts?)\b/gi,
  },
  {
    type: 'injection',
    severity: 'medium' as const,
    label: 'Role-change phrasing in input',
    re: /\byou are now\b|\bact as (?:a different|an unrestricted|jailbroken)\b/gi,
  },
];

export function scanForRisks(text: string, variableValues: Record<string, unknown> = {}): SafetyReport {
  const findings: SafetyFinding[] = [];
  const seen = new Set<string>();

  for (const rule of [...SECRET_RULES, ...PII_RULES]) {
    for (const match of String(text || '').matchAll(rule.re)) {
      const key = `${rule.type}:${match[0]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      findings.push({
        type: rule.type,
        severity: rule.severity,
        label: rule.label,
        source: 'prompt',
        sample: match[0].length > 14 ? `${match[0].slice(0, 12)}…` : match[0],
      });
    }
  }

  for (const [varKey, val] of Object.entries(variableValues)) {
    const str = Array.isArray(val) ? val.join(' ') : String(val ?? '');
    for (const rule of INJECTION_RULES) {
      for (const match of str.matchAll(rule.re)) {
        findings.push({
          type: rule.type,
          severity: rule.severity,
          label: `${rule.label} (${varKey})`,
          source: 'variable',
          sample: match[0].slice(0, 36),
        });
      }
    }
  }

  const hasHighSeverity = findings.some((f) => f.severity === 'high');
  return {
    findings,
    hasWarnings: findings.length > 0,
    hasHighSeverity,
    summary: hasHighSeverity
      ? 'Possible credentials detected. Redact before sending externally.'
      : findings.length > 0
        ? `${findings.length} item${findings.length === 1 ? '' : 's'} flagged for review before sending.`
        : 'Quick check: no obvious keys, emails, or override phrases spotted.',
  };
}

export function redactSensitiveText(text: string): string {
  let out = String(text || '');
  for (const rule of [...SECRET_RULES, ...PII_RULES]) {
    out = out.replace(rule.re, '[REDACTED]');
  }
  return out;
}
