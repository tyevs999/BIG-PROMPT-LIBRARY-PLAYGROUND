import type { PromptItem } from '../types.ts';

export type StackId = 'python' | 'node-ts' | 'nextjs' | 'go' | 'rust' | 'dotnet' | 'generic' | 'docker';

export interface StackOption {
  id: StackId;
  name: string;
  runtime: string;
  summary: string;
  setupCommand: string;
}

export const STACK_OPTIONS: StackOption[] = [
  {
    id: 'python',
    name: 'Python (venv)',
    runtime: 'Python 3.11+',
    summary: 'Isolated virtual environment with google-genai client, manifest loader, and smoke test.',
    setupCommand: 'python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt',
  },
  {
    id: 'node-ts',
    name: 'Node / TypeScript',
    runtime: 'Node 22+',
    summary: 'Typed CLI runner using @google/genai Interactions API with strict tsconfig and .env example.',
    setupCommand: 'npm install && npm run typecheck && npm start',
  },
  {
    id: 'nextjs',
    name: 'Next.js App Router',
    runtime: 'Node 22+',
    summary: 'Starter web UI with a server-side API route reading prompt-kit/manifest.json.',
    setupCommand: 'npm install && npm run dev',
  },
  {
    id: 'go',
    name: 'Go',
    runtime: 'Go 1.22+',
    summary: 'Lightweight standard-library HTTP runner loading your versioned prompt manifest.',
    setupCommand: 'go mod tidy && go run .',
  },
  {
    id: 'rust',
    name: 'Rust',
    runtime: 'Rust 1.80+',
    summary: 'Cargo binary with serde_json manifest loading and blocking reqwest client.',
    setupCommand: 'cargo fetch && cargo run',
  },
  {
    id: 'dotnet',
    name: '.NET Console',
    runtime: '.NET 8+',
    summary: 'Minimal C# console harness reading prompt-kit/manifest.json with System.Text.Json.',
    setupCommand: 'dotnet restore && dotnet run',
  },
  {
    id: 'docker',
    name: 'Docker Deployment',
    runtime: 'Docker Engine',
    summary: 'Multi-stage Dockerfile, .dockerignore, and docker-compose.yml for containerized hosting.',
    setupCommand: 'docker compose up --build',
  },
  {
    id: 'generic',
    name: 'Prompt Pack (No Runtime)',
    runtime: 'Markdown & JSON',
    summary: 'Portable prompt kit, variable schema, and instructions you can paste into any tool.',
    setupCommand: 'No install needed — share prompts/prompt.md directly.',
  },
];

export interface GeneratedFile {
  path: string;
  content: string;
}

export function generateStackFiles(
  workspaceName: string,
  stack: StackId,
  prompt?: PromptItem | null
): GeneratedFile[] {
  const safeName = workspaceName.trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-|-$/g, '') || 'prompt-workspace';
  const title = prompt?.title || safeName;
  const systemPrompt =
    prompt?.systemPrompt || 'You are a careful, practical collaborator. Be accurate, structured, and direct.';
  const body = prompt?.body || 'Complete the request below.\n\nTask: {{task}}';
  const variables = prompt?.variables || [
    { key: 'task', label: 'Task description', type: 'textarea', options: [], required: true, help: '', placeholder: 'Describe the task' },
  ];

  const manifest = JSON.stringify(
    {
      workspace: safeName,
      stack,
      promptId: prompt?.id || null,
      version: prompt?.version || 1,
      title,
      systemPrompt,
      body,
      variables,
      generatedAt: new Date().toISOString(),
    },
    null,
    2
  );

  const common: GeneratedFile[] = [
    {
      path: 'PROMPT_KIT.md',
      content: `# ${title}\n\n## System instructions\n\n${systemPrompt}\n\n## Prompt template\n\n${body}\n`,
    },
    { path: 'prompt-kit/manifest.json', content: manifest },
    {
      path: '.env.example',
      content: `GEMINI_API_KEY=your-server-side-key\n# Optional alternatives:\n# OPENAI_API_KEY=\n# ANTHROPIC_API_KEY=\n`,
    },
    {
      path: '.gitignore',
      content: `node_modules/\n.venv/\n.env\ndist/\ntarget/\nbin/\nobj/\n*.log\n`,
    },
  ];

  switch (stack) {
    case 'python':
      return [
        ...common,
        { path: 'requirements.txt', content: `google-genai>=1.0.0\npython-dotenv>=1.0.0\n` },
        {
          path: 'runner.py',
          content: `import json
import os
from pathlib import Path
from dotenv import load_dotenv
from google import genai

load_dotenv()
kit = json.loads(Path("prompt-kit/manifest.json").read_text(encoding="utf-8"))

def run_prompt(values: dict[str, str], model: str = "gemini-helium") -> str:
    prompt_text = kit["body"]
    for key, val in values.items():
        prompt_text = prompt_text.replace("{{" + key + "}}", val)
    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    interaction = client.interactions.create(
        model=model,
        system_instruction=kit["systemPrompt"],
        input=prompt_text,
        store=False,
    )
    return interaction.output_text or ""

if __name__ == "__main__":
    sample = {v["key"]: v.get("placeholder") or "Example" for v in kit["variables"]}
    print(run_prompt(sample))
`,
        },
        {
          path: 'tests/test_manifest.py',
          content: `import json
from pathlib import Path

def test_manifest_valid():
    data = json.loads(Path("prompt-kit/manifest.json").read_text(encoding="utf-8"))
    assert data["body"]
    assert isinstance(data["variables"], list)
`,
        },
        {
          path: 'setup.ps1',
          content: `$ErrorActionPreference = "Stop"\npython -m venv .venv\n.\\.venv\\Scripts\\python.exe -m pip install -r requirements.txt\nWrite-Host "Ready: ${safeName}"\n`,
        },
        {
          path: 'setup.sh',
          content: `#!/usr/bin/env bash\nset -euo pipefail\npython3 -m venv .venv\nsource .venv/bin/activate\npip install -r requirements.txt\necho "Ready: ${safeName}"\n`,
        },
      ];

    case 'node-ts':
      return [
        ...common,
        {
          path: 'package.json',
          content: JSON.stringify(
            {
              name: safeName,
              version: '1.0.0',
              private: true,
              type: 'module',
              scripts: { start: 'tsx src/index.ts', typecheck: 'tsc --noEmit' },
              dependencies: { '@google/genai': '^2.4.0', dotenv: '^17.0.0' },
              devDependencies: { tsx: '^4.21.0', typescript: '^5.8.0', '@types/node': '^22.0.0' },
            },
            null,
            2
          ),
        },
        {
          path: 'tsconfig.json',
          content: JSON.stringify(
            { compilerOptions: { target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', strict: true, noEmit: true }, include: ['src'] },
            null,
            2
          ),
        },
        {
          path: 'src/index.ts',
          content: `import 'dotenv/config';
import fs from 'node:fs';
import { GoogleGenAI } from '@google/genai';

const kit = JSON.parse(fs.readFileSync('prompt-kit/manifest.json', 'utf8'));
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

let input = String(kit.body);
for (const v of kit.variables) {
  input = input.replaceAll(\`{{\${v.key}}}\`, v.placeholder || 'Example value');
}

const interaction = await ai.interactions.create({
  model: 'gemini-helium',
  system_instruction: kit.systemPrompt,
  input,
  store: false,
});

console.log(interaction.output_text);
`,
        },
      ];

    case 'nextjs':
      return [
        ...common,
        {
          path: 'package.json',
          content: JSON.stringify(
            {
              name: safeName,
              version: '1.0.0',
              private: true,
              scripts: { dev: 'next dev', build: 'next build', start: 'next start' },
              dependencies: { '@google/genai': '^2.4.0', next: '^15.2.0', react: '^19.0.0', 'react-dom': '^19.0.0' },
              devDependencies: { typescript: '^5.8.0', '@types/node': '^22.0.0', '@types/react': '^19.0.0' },
            },
            null,
            2
          ),
        },
        {
          path: 'app/api/prompt/route.ts',
          content: `import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

export async function POST(req: Request) {
  const { values = {} } = await req.json();
  const kit = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'prompt-kit/manifest.json'), 'utf8'));
  let input = String(kit.body);
  for (const [key, value] of Object.entries(values)) {
    input = input.replaceAll(\`{{\${key}}}\`, String(value ?? ''));
  }
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: kit.systemPrompt,
    input,
    store: false,
  });
  return Response.json({ text: interaction.output_text ?? '' });
}
`,
        },
        {
          path: 'app/page.tsx',
          content: `'use client';
import { useState } from 'react';

export default function Home() {
  const [output, setOutput] = useState('');
  async function run() {
    const res = await fetch('/api/prompt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ values: {} }) });
    const data = await res.json();
    setOutput(data.text || data.error || '');
  }
  return <main style={{ padding: 32 }}><h1>${title}</h1><button onClick={run}>Run prompt</button><pre>{output}</pre></main>;
}
`,
        },
      ];

    case 'go':
      return [
        ...common,
        { path: 'go.mod', content: `module promptarchitect/${safeName.replace(/-/g, '_')}\n\ngo 1.22\n` },
        {
          path: 'main.go',
          content: `package main

import (
\t"encoding/json"
\t"fmt"
\t"os"
)

type Manifest struct {
\tTitle        string \`json:"title"\`
\tSystemPrompt string \`json:"systemPrompt"\`
\tBody         string \`json:"body"\`
}

func main() {
\traw, err := os.ReadFile("prompt-kit/manifest.json")
\tif err != nil {
\t\tpanic(err)
\t}
\tvar kit Manifest
\tif err := json.Unmarshal(raw, &kit); err != nil {
\t\tpanic(err)
\t}
\tfmt.Printf("Loaded %s (%d chars)\\n", kit.Title, len(kit.Body))
}
`,
        },
      ];

    case 'rust':
      return [
        ...common,
        {
          path: 'Cargo.toml',
          content: `[package]\nname = "${safeName.replace(/-/g, '_')}"\nversion = "0.1.0"\nedition = "2021"\n\n[dependencies]\nserde_json = "1"\n`,
        },
        {
          path: 'src/main.rs',
          content: `fn main() -> Result<(), Box<dyn std::error::Error>> {
    let raw = std::fs::read_to_string("prompt-kit/manifest.json")?;
    let kit: serde_json::Value = serde_json::from_str(&raw)?;
    println!("Loaded prompt: {}", kit["title"]);
    Ok(())
}
`,
        },
      ];

    case 'dotnet':
      return [
        ...common,
        {
          path: 'PromptRunner.csproj',
          content: `<Project Sdk="Microsoft.NET.Sdk">\n  <PropertyGroup>\n    <OutputType>Exe</OutputType>\n    <TargetFramework>net8.0</TargetFramework>\n  </PropertyGroup>\n</Project>\n`,
        },
        {
          path: 'Program.cs',
          content: `using System;\nusing System.IO;\nusing System.Text.Json;\n\nvar doc = JsonDocument.Parse(File.ReadAllText("prompt-kit/manifest.json"));\nConsole.WriteLine($"Loaded: {doc.RootElement.GetProperty("title").GetString()}");\n`,
        },
      ];

    case 'docker':
      return [
        ...common,
        {
          path: 'Dockerfile',
          content: `FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
EXPOSE 3000
CMD ["node", "server.ts"]
`,
        },
        {
          path: '.dockerignore',
          content: `node_modules\ndist\n.env\n.git\n*.log\n`,
        },
        {
          path: 'docker-compose.yml',
          content: `services:
  promptarchitect:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - GEMINI_API_KEY=\${GEMINI_API_KEY}
    restart: unless-stopped
`,
        },
      ];

    default:
      return [
        ...common,
        {
          path: 'prompts/prompt.md',
          content: `# ${title}\n\n## System instructions\n\n${systemPrompt}\n\n## Prompt\n\n${body}\n`,
        },
        {
          path: 'prompts/variables.json',
          content: JSON.stringify(variables, null, 2),
        },
      ];
  }
}
