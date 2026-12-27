import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_MODELS = new Set(['gemini-helium', 'gemini-3.5-flash-lite']);
const ALLOWED_THINKING = new Set(['minimal', 'low', 'medium', 'high']);

const MODEL_META: Record<string, { label: string; context: number; inputPerM: number; outputPerM: number; notes: string }> = {
  'gemini-helium': {
    label: 'Gemini Helium',
    context: 1_048_576,
    inputPerM: 0.15,
    outputPerM: 0.6,
    notes: 'Balanced reasoning and speed for everyday prompt testing.',
  },
  'gemini-3.5-flash-lite': {
    label: 'Gemini 3.5 Flash Lite',
    context: 1_048_576,
    inputPerM: 0.08,
    outputPerM: 0.3,
    notes: 'Ultra-fast, lightweight model ideal for quick smoke tests.',
  },
};

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return null;
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function approxTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

function normalizeModel(raw: unknown): string {
  const candidate = typeof raw === 'string' ? raw.trim() : '';
  return ALLOWED_MODELS.has(candidate) ? candidate : 'gemini-helium';
}

function normalizeThinking(raw: unknown, model: string): 'minimal' | 'low' | 'medium' | 'high' | undefined {
  if (typeof raw !== 'string') return undefined;
  const val = raw.trim().toLowerCase();
  if (!ALLOWED_THINKING.has(val)) return undefined;
  if (model === 'gemini-3.5-flash-lite' && val !== 'minimal' && val !== 'low') {
    return 'minimal';
  }
  return val as 'minimal' | 'low' | 'medium' | 'high';
}

function formatApiError(err: unknown): { status: number; code: string; message: string; hint: string } {
  const rawMessage = err instanceof Error ? err.message : String(err || 'Unknown error');
  const statusCandidate = (err as { status?: number })?.status;

  if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(rawMessage) || statusCandidate === 401 || statusCandidate === 403) {
    return {
      status: 403,
      code: 'AUTH_ERROR',
      message: 'The server API credential was rejected or is missing permissions.',
      hint: 'Verify the configured API key in Settings > Secrets and try again.',
    };
  }
  if (/RESOURCE_EXHAUSTED|quota|rate limit|429/i.test(rawMessage) || statusCandidate === 429) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message: 'The API quota or rate limit was reached.',
      hint: 'Wait a few seconds, switch to Gemini 3.5 Flash Lite, or retry.',
    };
  }
  if (/NOT_FOUND|404/i.test(rawMessage) || statusCandidate === 404) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: 'The requested model could not be found.',
      hint: 'Switch to Gemini Helium or Gemini 3.5 Flash Lite.',
    };
  }
  if (/timeout|aborted|ETIMEDOUT/i.test(rawMessage)) {
    return {
      status: 504,
      code: 'TIMEOUT',
      message: 'The request timed out before the model finished responding.',
      hint: 'Try a shorter prompt or lower the thinking level.',
    };
  }
  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    message: rawMessage.slice(0, 300),
    hint: 'Check your connection and retry, or copy the prompt to launch externally.',
  };
}

async function runSinglePrompt(opts: {
  prompt: string;
  systemPrompt?: string;
  model?: string;
  thinkingLevel?: string;
  jsonMode?: boolean;
}) {
  const ai = getGeminiClient();
  if (!ai) {
    const missingErr = new Error('GEMINI_API_KEY is not configured on the server.');
    (missingErr as { status?: number }).status = 503;
    throw missingErr;
  }

  const model = normalizeModel(opts.model);
  const thinkingLevel = normalizeThinking(opts.thinkingLevel, model);
  const prompt = opts.prompt.trim().slice(0, 32_000);
  const systemInstruction = (opts.systemPrompt || '').trim().slice(0, 12_000);

  if (!prompt) {
    const badErr = new Error('Prompt text cannot be empty.');
    (badErr as { status?: number }).status = 400;
    throw badErr;
  }

  const startedAt = Date.now();
  const payload: Record<string, unknown> = {
    model,
    input: prompt,
    store: false,
    stream: false,
  };
  if (systemInstruction) {
    payload.system_instruction = systemInstruction;
  }
  if (thinkingLevel) {
    payload.generation_config = { thinking_level: thinkingLevel };
  }
  if (opts.jsonMode) {
    payload.response_format = { type: 'text', mime_type: 'application/json' };
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const rawInteraction = await ai.interactions.create(
        payload as unknown as Parameters<typeof ai.interactions.create>[0]
      );
      const interaction = rawInteraction as { output_text?: string; id?: string };
      const outputText = typeof interaction.output_text === 'string' ? interaction.output_text : '';
      const latencyMs = Date.now() - startedAt;
      const inputTokens = approxTokens(systemInstruction) + approxTokens(prompt);
      const outputTokens = approxTokens(outputText);
      const meta = MODEL_META[model];
      const estimatedCostUsd = Number(
        ((inputTokens * meta.inputPerM + outputTokens * meta.outputPerM) / 1_000_000).toFixed(6)
      );

      return {
        ok: true,
        model,
        modelLabel: meta.label,
        thinkingLevel: thinkingLevel || 'default',
        outputText,
        latencyMs,
        inputTokens,
        outputTokens,
        estimatedCostUsd,
        testedAt: new Date().toISOString(),
        interactionId: typeof interaction.id === 'string' ? interaction.id : null,
      };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable = /503|502|500|overloaded|temporarily/i.test(msg);
      if (attempt === 0 && retryable) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function createServerApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const apiReady = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
    res.json({
      ok: true,
      service: 'promptarchitect',
      apiReady,
      models: Object.entries(MODEL_META).map(([id, meta]) => ({ id, ...meta })),
      time: new Date().toISOString(),
    });
  });

  app.post('/api/test', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const prompt = typeof body.prompt === 'string' ? body.prompt : '';
      const systemPrompt = typeof body.systemPrompt === 'string' ? body.systemPrompt : '';
      const model = typeof body.model === 'string' ? body.model : 'gemini-helium';
      const thinkingLevel = typeof body.thinkingLevel === 'string' ? body.thinkingLevel : undefined;
      const jsonMode = Boolean(body.jsonMode);

      if (!prompt.trim()) {
        res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Prompt text is required.', hint: 'Fill in the required fields or add prompt text before testing.' } });
        return;
      }

      const result = await runSinglePrompt({ prompt, systemPrompt, model, thinkingLevel, jsonMode });
      res.json(result);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 503) {
        res.status(503).json({
          error: {
            code: 'NOT_CONFIGURED',
            message: 'Server-side Gemini API key is not set yet.',
            hint: 'Add your API key in Settings > Secrets to enable live execution, or use the one-click platform links and clipboard copy.',
          },
        });
        return;
      }
      if (status === 400) {
        res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: err instanceof Error ? err.message : 'Invalid request.',
            hint: 'Check your prompt input and try again.',
          },
        });
        return;
      }
      const mapped = formatApiError(err);
      res.status(mapped.status).json({ error: mapped });
    }
  });

  app.post('/api/test/compare', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const variantA = body.variantA && typeof body.variantA === 'object' ? body.variantA : null;
      const variantB = body.variantB && typeof body.variantB === 'object' ? body.variantB : null;
      const model = typeof body.model === 'string' ? body.model : 'gemini-helium';
      const thinkingLevel = typeof body.thinkingLevel === 'string' ? body.thinkingLevel : 'low';

      if (!variantA?.prompt?.trim() || !variantB?.prompt?.trim()) {
        res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Both versions need prompt text to run a comparison.',
            hint: 'Select two versions with content and try again.',
          },
        });
        return;
      }

      const [resA, resB] = await Promise.all([
        runSinglePrompt({
          prompt: String(variantA.prompt),
          systemPrompt: typeof variantA.systemPrompt === 'string' ? variantA.systemPrompt : '',
          model,
          thinkingLevel,
        }),
        runSinglePrompt({
          prompt: String(variantB.prompt),
          systemPrompt: typeof variantB.systemPrompt === 'string' ? variantB.systemPrompt : '',
          model,
          thinkingLevel,
        }),
      ]);

      res.json({ ok: true, model: normalizeModel(model), variantA: resA, variantB: resB });
    } catch (err) {
      const mapped = formatApiError(err);
      res.status(mapped.status).json({ error: mapped });
    }
  });

  app.post('/api/test/batch', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const items = Array.isArray(body.items) ? body.items.slice(0, 5) : [];
      const model = typeof body.model === 'string' ? body.model : 'gemini-3.5-flash-lite';
      if (!items.length) {
        res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'Select at least one prompt to smoke test.', hint: 'Choose up to 5 prompts and try again.' },
        });
        return;
      }

      const results = [];
      for (const item of items) {
        const id = typeof item?.id === 'string' ? item.id : 'unknown';
        const prompt = typeof item?.prompt === 'string' ? item.prompt : '';
        const systemPrompt = typeof item?.systemPrompt === 'string' ? item.systemPrompt : '';
        try {
          const out = await runSinglePrompt({
            prompt,
            systemPrompt,
            model,
            thinkingLevel: model === 'gemini-3.5-flash-lite' ? 'minimal' : 'low',
          });
          results.push({ id, status: out.outputText.trim() ? 'pass' : 'fail', ...out });
        } catch (err) {
          const mapped = formatApiError(err);
          results.push({ id, status: 'fail', error: mapped.message, hint: mapped.hint, testedAt: new Date().toISOString() });
        }
      }
      res.json({ ok: true, results });
    } catch (err) {
      const mapped = formatApiError(err);
      res.status(mapped.status).json({ error: mapped });
    }
  });

  return app;
}

async function start() {
  const app = createServerApp();

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get(/.*/, (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`PromptArchitect server listening on http://${HOST}:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
