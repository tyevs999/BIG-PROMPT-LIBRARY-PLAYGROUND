import type { PromptVariable } from '../types.ts';

export interface MasterPromptDraft {
  name: string;
  role: string;
  audience: string;
  goal: string;
  successCriteria: string;
  tone: string;
  constraints: string[];
  outputFormat: string;
  context: string;
  variables: PromptVariable[];
}

export function compileMasterPrompt(spec: MasterPromptDraft) {
  const role = spec.role.trim() || 'a careful, domain-informed collaborator';
  const audience = spec.audience.trim() || 'the requester';
  const goal = spec.goal.trim() || 'produce a clear, actionable deliverable';
  const success =
    spec.successCriteria.trim() ||
    'the output is accurate, directly answers the brief, and calls out any missing facts';
  const tone = spec.tone.trim() || 'clear, direct, and practical';
  const outputFormat = spec.outputFormat.trim() || 'structured sections with concise headings';
  const context = spec.context.trim();
  const constraints = spec.constraints.map((c) => c.trim()).filter(Boolean);

  const systemLines = [
    `Act as ${role}.`,
    `Audience: ${audience}.`,
    `Primary objective: ${goal}.`,
    `Success criteria: ${success}.`,
    `Tone and voice: ${tone}.`,
    `Output structure: ${outputFormat}.`,
  ];

  if (context) systemLines.push(`Working context: ${context}`);

  if (constraints.length > 0) {
    systemLines.push('', 'Guardrails:');
    for (const c of constraints) systemLines.push(`- ${c}`);
  }

  systemLines.push(
    '',
    'Accuracy rules:',
    '- Do not fabricate facts, citations, benchmarks, or API names.',
    '- When key details are missing, state the assumption or ask a focused question.'
  );

  const masterLines = [`Apply the system instructions to the task below.`, `Task: ${goal}`];
  if (spec.variables.length > 0) {
    masterLines.push('', 'Inputs:');
    for (const v of spec.variables) {
      masterLines.push(`- ${v.label}: {{${v.key}}}`);
    }
  }
  masterLines.push('', 'Deliver the finished result directly without unnecessary preamble.');

  return {
    compiledSystemPrompt: systemLines.join('\n'),
    compiledMasterPrompt: masterLines.join('\n'),
  };
}

export function buildExportBundles(params: {
  name: string;
  systemPrompt: string;
  prompt: string;
  variables: PromptVariable[];
}) {
  const sys = params.systemPrompt.trim();
  const body = params.prompt.trim();
  const combined = sys ? `${sys}\n\n---\n\n${body}` : body;
  const varDoc =
    params.variables.length > 0
      ? '\n\n## Variables\n' +
        params.variables
          .map(
            (v) =>
              `- **${v.label}** (\`{{${v.key}}}\`)${v.required ? ' — required' : ' — optional'}${
                v.options.length ? ` | Options: ${v.options.join(', ')}` : ''
              }`
          )
          .join('\n')
      : '';

  return {
    markdown: `# ${params.name}\n\n## System instructions\n\n${sys || '(none)'}\n\n## Prompt\n\n${body}${varDoc}\n`,
    customGpt: combined.slice(0, 8000),
    claudeProject: (sys || body).slice(0, 20000),
    geminiGem: (sys ? `${sys}\n\n${body}` : body).slice(0, 10000),
    json: JSON.stringify(
      {
        name: params.name,
        systemPrompt: sys,
        prompt: body,
        variables: params.variables,
      },
      null,
      2
    ),
  };
}

export function buildIntegrationSnippets(systemPrompt: string, prompt: string) {
  const sys = JSON.stringify(systemPrompt.trim());
  const usr = JSON.stringify(prompt.trim());

  return {
    'gemini-ts': `import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const interaction = await ai.interactions.create({
  model: "gemini-helium",
  system_instruction: ${sys},
  input: ${usr},
  store: false,
});

console.log(interaction.output_text);`,
    'openai-ts': `import OpenAI from "openai";

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const completion = await client.chat.completions.create({
  model: "gpt-4.1-mini",
  messages: [
    { role: "system", content: ${sys} },
    { role: "user", content: ${usr} },
  ],
});

console.log(completion.choices[0].message.content);`,
    'anthropic-ts': `import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const message = await client.messages.create({
  model: "claude-sonnet-4-5",
  max_tokens: 2048,
  system: ${sys},
  messages: [{ role: "user", content: ${usr} }],
});

console.log(message.content.filter((b) => b.type === "text").map((b) => b.text).join("\\n"));`,
    'python-gemini': `import os
from google import genai

client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])

interaction = client.interactions.create(
    model="gemini-helium",
    system_instruction=${sys},
    input=${usr},
    store=False,
)

print(interaction.output_text)`,
    curl: `curl -X POST http://localhost:3000/api/test \\
  -H "Content-Type: application/json" \\
  -d ${JSON.stringify(
    JSON.stringify({
      model: 'gemini-helium',
      systemPrompt: systemPrompt.trim(),
      prompt: prompt.trim(),
      thinkingLevel: 'low',
    })
  )}`,
  };
}
