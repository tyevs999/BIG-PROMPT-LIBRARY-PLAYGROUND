import type { PlatformTarget } from '../types.ts';

export const PLATFORMS: PlatformTarget[] = [
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    url: 'https://chatgpt.com/',
    prefillParam: 'q',
    maxUrlChars: 1800,
    hint: 'Pre-fills the prompt when it fits within safe URL limits.',
  },
  {
    id: 'claude',
    name: 'Claude',
    url: 'https://claude.ai/new',
    prefillParam: 'q',
    maxUrlChars: 1800,
    hint: 'Opens a new Claude chat with pre-fill when short enough.',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    url: 'https://gemini.google.com/app',
    prefillParam: null,
    maxUrlChars: 0,
    hint: 'Copies prompt to clipboard and opens Gemini ready to paste.',
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    url: 'https://www.perplexity.ai/',
    prefillParam: 'q',
    maxUrlChars: 1600,
    hint: 'Pre-fills a research query when within URL limits.',
  },
  {
    id: 'grok',
    name: 'Grok',
    url: 'https://grok.com/',
    prefillParam: 'q',
    maxUrlChars: 1600,
    hint: 'Opens Grok with your prompt pre-filled when short enough.',
  },
  {
    id: 'copilot',
    name: 'Copilot',
    url: 'https://copilot.microsoft.com/',
    prefillParam: 'q',
    maxUrlChars: 1400,
    hint: 'Pre-fills Copilot when within safe URL length.',
  },
  {
    id: 'mistral',
    name: 'Mistral',
    url: 'https://chat.mistral.ai/chat',
    prefillParam: null,
    maxUrlChars: 0,
    hint: 'Copies prompt to clipboard and opens Le Chat.',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    url: 'https://chat.deepseek.com/',
    prefillParam: null,
    maxUrlChars: 0,
    hint: 'Copies prompt to clipboard and opens DeepSeek.',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    url: 'https://openrouter.ai/chat',
    prefillParam: null,
    maxUrlChars: 0,
    hint: 'Copies prompt to clipboard and opens OpenRouter chat.',
  },
];

export interface ComposedTarget {
  platform: PlatformTarget;
  textToCopy: string;
  url: string;
  strategy: 'prefill' | 'clipboard';
  charCount: number;
  warning: string | null;
}

export function composeForPlatform(
  platformId: string,
  rendered: string,
  renderedSystem = ''
): ComposedTarget {
  const platform = PLATFORMS.find((p) => p.id === platformId) || PLATFORMS[0];
  const sys = String(renderedSystem || '').trim();
  const task = String(rendered || '').trim();
  const textToCopy = sys ? `System instructions:\n${sys}\n\n---\n\n${task}` : task;
  const encoded = encodeURIComponent(textToCopy);
  const canPrefill = Boolean(platform.prefillParam) && encoded.length <= platform.maxUrlChars;
  const url = canPrefill
    ? `${platform.url}?${platform.prefillParam}=${encoded}`
    : platform.url;

  const warning = canPrefill
    ? null
    : textToCopy.length > 1400
      ? `Prompt is ${textToCopy.length.toLocaleString()} characters — too long for a reliable link. Copy first, then paste in ${platform.name}.`
      : `${platform.name} works best with clipboard paste. Copy your prompt, then press Ctrl+V or Cmd+V after opening.`;

  return {
    platform,
    textToCopy,
    url,
    strategy: canPrefill ? 'prefill' : 'clipboard',
    charCount: textToCopy.length,
    warning,
  };
}

export function estimateTokens(text = ''): number {
  if (!text) return 0;
  return Math.ceil(String(text).length / 4);
}

export interface TokenEstimate {
  inputTokens: number;
  expectedOutputTokens: number;
  totalTokens: number;
  contextWindow: number;
  exceedsContext: boolean;
  estimatedCostUsd: number;
}

export const MODEL_PRICING: Record<string, { label: string; context: number; inputPerM: number; outputPerM: number }> = {
  'gemini-helium': { label: 'Gemini Helium', context: 1_048_576, inputPerM: 0.15, outputPerM: 0.6 },
  'gemini-3.5-flash-lite': { label: 'Gemini 3.5 Flash Lite', context: 1_048_576, inputPerM: 0.08, outputPerM: 0.3 },
};

export function estimatePromptCost(
  systemPrompt: string,
  prompt: string,
  model = 'gemini-helium',
  expectedOutputTokens = 750
): TokenEstimate {
  const pricing = MODEL_PRICING[model] || MODEL_PRICING['gemini-helium'];
  const inputTokens = estimateTokens(systemPrompt) + estimateTokens(prompt) + 8;
  const estimatedCostUsd = Number(
    ((inputTokens * pricing.inputPerM + expectedOutputTokens * pricing.outputPerM) / 1_000_000).toFixed(6)
  );
  return {
    inputTokens,
    expectedOutputTokens,
    totalTokens: inputTokens + expectedOutputTokens,
    contextWindow: pricing.context,
    exceedsContext: inputTokens + expectedOutputTokens > pricing.context,
    estimatedCostUsd,
  };
}
