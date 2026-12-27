export const LEARN_SECTIONS = {
  comparison: [
    {
      dimension: 'Purpose',
      systemPrompt: 'Sets persistent rules, persona, boundaries, tone, and output structure for an entire session or app.',
      masterPrompt: 'Reusable, parameterized blueprint that assembles repeatable task instructions using structured inputs.',
    },
    {
      dimension: 'Lifespan',
      systemPrompt: 'Long-lived. Changes rarely and is versioned like application configuration.',
      masterPrompt: 'Executed repeatedly with different variable values filled by users or software pipelines.',
    },
    {
      dimension: 'Where it lives',
      systemPrompt: 'Dedicated system_instruction parameter, Custom GPT instructions, or Claude Project instructions.',
      masterPrompt: 'Prompt library, app templates, API payloads, or chained workflow packs.',
    },
    {
      dimension: 'Typical failure',
      systemPrompt: 'Too vague ("be helpful"), conflicting rules, or missing uncertainty/refusal guidance.',
      masterPrompt: 'Missing input constraints, ambiguous placeholders, or zero specification of the deliverable format.',
    },
  ],
  whyItMatters: [
    {
      title: 'Predictable output shape',
      detail: 'Clear formatting rules eliminate manual cleanup when prompts feed dashboards, documents, or downstream APIs.',
    },
    {
      title: 'Lower drift across versions',
      detail: 'Separating durable guardrails from changing task data lets you edit one without accidentally weakening the other.',
    },
    {
      title: 'Safer accuracy boundaries',
      detail: 'Explicit rules to mark assumptions and avoid inventing citations dramatically reduce confident guesswork.',
    },
    {
      title: 'Faster team reuse',
      detail: 'Structured dropdowns, radios, and multi-select inputs capture expert judgment once so anyone can run great prompts.',
    },
  ],
  weakVsStrong: [
    {
      topic: 'Code Review',
      weak: 'Review this code and tell me if there are any bugs.',
      strongSystem: 'Review code like a pragmatic teammate: cite exact lines, explain concrete failure modes, and separate blockers from optional polish.',
      strongPrompt: 'Evaluate this {{language}} change against {{focus}} priorities. Group output into Must fix, Should fix, and Nice to have. List what you could not verify without running tests.',
    },
    {
      topic: 'Research Synthesis',
      weak: 'Summarize these notes about market demand.',
      strongSystem: 'Distinguish directly supported facts from inference. Never invent statistics or citations absent from the supplied notes.',
      strongPrompt: 'Synthesize the notes below for {{audience}}. Organize into Consensus findings, Contradictions, Open evidence gaps, and Three testable next questions.',
    },
    {
      topic: 'Operations SOP',
      weak: 'Write an SOP for onboarding a vendor.',
      strongSystem: 'Write operational procedures that a newcomer can execute without hidden tribal knowledge. Include clear owners and verification gates.',
      strongPrompt: 'Draft a step-by-step SOP for {{process}} with role {{owner}}. Include entry prerequisites, numbered steps with exit checks, exception paths, and a completion checklist.',
    },
  ],
  antiPatterns: [
    {
      title: 'Mega-prompts with no variable slots',
      fix: 'Extract changing facts (audience, stack, constraints, timeframe) into explicit {{variables}} with sensible defaults.',
    },
    {
      title: 'Contradictory directives',
      fix: 'Avoid demanding both "exhaustive detail" and "under 100 words" in the same prompt; state explicit priority order.',
    },
    {
      title: 'Hidden tribal context',
      fix: 'Add a short working-context block rather than assuming the model knows your team terminology or compliance rules.',
    },
    {
      title: 'Untested edits in production',
      fix: 'Save a new version with a change note, inspect the line diff, and run a side-by-side API comparison before replacing the baseline.',
    },
  ],
  glossary: [
    { term: 'System prompt', def: 'Durable instructions placed above the user request that define role, guardrails, tone, and output rules.' },
    { term: 'Master prompt', def: 'A reusable template combining a system framing with structured {{variable}} slots you fill for each task.' },
    { term: 'Structured intake', def: 'Using dropdowns, radio buttons, checkboxes, and multi-select choices instead of blank text boxes so inputs stay consistent.' },
    { term: 'Version diff', def: 'A line-by-line comparison showing exactly what was added or removed between two saved versions of a prompt.' },
    { term: 'Thinking level', def: 'Reasoning-depth setting on Gemini models trading speed and token usage against deeper multi-step analysis.' },
    { term: 'Workflow pack', def: 'An ordered chain of prompts that cover an entire repeatable outcome, such as shipping a feature or running an incident review.' },
  ],
};

export const USER_MANUAL_MD = `# PromptArchitect User Manual

Welcome to **PromptArchitect** — your workspace for organizing, versioning, customizing, and testing AI prompts across development, architecture, research, product, and business operations.

## 1. Finding & Running Your First Prompt
1. Open the **Library** view. It comes pre-loaded with 120 originally authored prompts across 11 categories (including 20 beginner-friendly **Quick Starts & Scaffolds**).
2. Search by keyword (press \`/\` anywhere to focus the search bar), filter by category, complexity, favorites, custom items, or tested status.
3. Click any prompt row or card to open its **Intake & Test Drawer**.
4. Fill in the structured fields (dropdowns, radio buttons, multi-select options, and text inputs). Click **Use profile** to auto-fill common defaults, or **Fill sample answers** to test immediately.
5. Watch the live rendered preview, estimated token usage, and safety scanner update automatically.

## 2. Testing Prompts with the Gemini API
1. Inside the prompt drawer or the **Playground**, choose **Gemini Helium** (balanced reasoning) or **Gemini 3.5 Flash Lite** (fast smoke tests).
2. Pick a thinking level (**minimal**, **low**, **medium**, or **high**) and click **Run API test**.
3. Every run records latency, approximate input/output tokens, estimated cost, and the model response right alongside the prompt. Passed prompts show a **Tested** label in the library.
4. From the **Versions** tab inside any prompt drawer, use **Compare A/B via API** to run two saved versions against the same inputs and inspect the results side by side.

## 3. Version Control & Safe Editing
- Click **Edit / New version** on any prompt to refine its system instructions, prompt body, tags, or variable schema.
- Every save creates an immutable version snapshot with a change note — nothing is overwritten silently.
- Open the **Versions** tab to inspect exact line-by-line additions and removals (**Unified** or **Side-by-side** diff) and restore any prior version in one click.
- Use **Duplicate as custom** to fork a prompt for a separate team or workflow.

## 4. Sending to External Platforms
- Inside the **Preview & Send** tab, choose your destination platform (ChatGPT, Claude, Gemini, Perplexity, Grok, Copilot, Mistral, DeepSeek, or OpenRouter).
- When a prompt fits within safe URL limits, the launch link pre-fills it automatically. When a prompt is longer or a platform ignores query strings, PromptArchitect clearly tells you to copy first and paste after opening.
- Export platform-ready instruction bundles for **Custom GPTs**, **Claude Projects**, **Gemini Gems**, Markdown, or JSON.

## 5. Playground, Master Prompt Wizard & Stacks
- **Playground**: Remix system and task prompts non-destructively with tone, length, and strictness controls, optionally enforce JSON output, diff against your baseline, and save winning experiments as new prompts or versions.
- **Wizard**: Build reusable system + master prompts in 6 guided steps (or start from any existing library prompt), save with full version history, and copy SDK snippets for Gemini, OpenAI, Anthropic, Python, or cURL.
- **Stacks**: Generate ready-to-download starter files for Python (venv), Node/TypeScript, Next.js, Go, Rust, .NET, Docker, or a runtime-free Prompt Pack.

## 6. Profiles, Workflow Packs & Backups
- Manage reusable **Input Profiles** and multi-step **Workflow Packs** inside **Admin & Docs**.
- Export a full JSON backup anytime or import a previous snapshot to restore your library, versions, test history, favorites, and master prompts.`;

export const ADMIN_GUIDE_MD = `# PromptArchitect Admin Guide

This guide covers architecture, runtime configuration, server-side API testing, backup operations, and container deployment.

## Architecture Overview
- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4 with dual light/dark semantic tokens and localStorage persistence.
- **Backend**: Express server (\`server.ts\`) running on port \`3000\`, mounting Vite middleware in development and serving static \`dist/\` assets in production.
- **AI Execution**: Server-side \`@google/genai\` SDK using the Interactions API (\`ai.interactions.create\`) with \`store: false\` so prompt inputs are not retained server-side.

## Environment Variables
Configure secrets strictly on the server (never prefix private keys with \`VITE_\`):
- \`GEMINI_API_KEY\` — Required for \`/api/test\`, \`/api/test/compare\`, and \`/api/test/batch\`. Managed via **Settings > Secrets** in AI Studio or environment variables when self-hosting.
- \`PORT\` — Defaults to \`3000\`.
- \`NODE_ENV\` — Set to \`production\` when serving built assets from \`dist/\`.

## Backend API Endpoints
- \`GET /api/health\` — Reports server readiness, whether \`GEMINI_API_KEY\` is configured, and supported model metadata.
- \`POST /api/test\` — Executes one rendered prompt with optional \`systemPrompt\`, \`model\` (\`gemini-helium\` or \`gemini-3.5-flash-lite\`), \`thinkingLevel\`, and \`jsonMode\`.
- \`POST /api/test/compare\` — Runs two prompt versions concurrently for side-by-side quality comparison.
- \`POST /api/test/batch\` — Runs sequential smoke tests for up to 5 prompts per request.

## Safety & Input Safeguards
- All client-side Markdown rendering uses safe React elements (no raw HTML injection).
- Pre-send scanning flags likely API keys, bearer tokens, private key blocks, emails, phone numbers, ID patterns, and prompt-override phrasing inside variable values, with one-click redaction.
- Template substitution executes in a single pass so variable text containing \`{{other_key}}\` cannot trigger unintended recursive interpolation.
- Server routes enforce model/thinking allowlists, input size limits, automatic single retry on transient 5xx responses, and structured error envelopes.

## Backup, Restore & Reset
- Use **Admin & Docs > Data & Backup** to export the entire workspace as a timestamped \`promptarchitect-backup.json\` file.
- Importing validates the backup format and restores prompts, versions, favorites, test records, master prompts, profiles, and workflow packs atomically.
- **Reset to seeded library** restores the original 120-prompt catalog cleanly without touching server configuration.

## Containerization (Docker Alternative)
To run PromptArchitect as a portable container, generate the **Docker Deployment** bundle from the **Stacks** view:
1. Build and start with \`docker compose up --build\`.
2. Pass \`GEMINI_API_KEY\` via runtime environment (never bake secrets into the image).
3. Expose port \`3000\` behind your TLS reverse proxy for team access.`;
