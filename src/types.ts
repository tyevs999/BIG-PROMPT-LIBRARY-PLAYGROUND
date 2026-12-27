export type VariableType =
  | 'text'
  | 'textarea'
  | 'select'
  | 'dropdown'
  | 'radio'
  | 'multiselect'
  | 'number'
  | 'checkbox';

export type VariableValue = string | number | boolean | string[];

export interface PromptVariable {
  key: string;
  label: string;
  type: VariableType;
  options: string[];
  default?: VariableValue;
  required: boolean;
  help: string;
  placeholder: string;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  icon: string;
  sortOrder: number;
}

export type Complexity = 'beginner' | 'intermediate' | 'advanced';

export interface PromptVersion {
  version: number;
  title: string;
  summary: string;
  body: string;
  systemPrompt: string;
  variables: PromptVariable[];
  changeNote: string;
  createdAt: string;
}

export type PromptCheckType =
  | 'contains'
  | 'not-contains'
  | 'max-words'
  | 'valid-json'
  | 'has-heading';

export interface PromptCheck {
  id: string;
  type: PromptCheckType;
  label: string;
  value: string;
}

export interface PromptCheckResult {
  checkId: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface PromptTestRecord {
  id: string;
  promptId: string;
  version: number;
  model: string;
  thinkingLevel: string;
  status: 'pass' | 'fail';
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  outputText: string;
  renderedPrompt: string;
  checkResults?: PromptCheckResult[];
  rating?: 'good' | 'needs-work';
  error?: string;
  testedAt: string;
}

export interface PromptItem {
  id: string;
  categoryId: string;
  title: string;
  summary: string;
  body: string;
  systemPrompt: string;
  variables: PromptVariable[];
  tags: string[];
  recommendedModels: string[];
  complexity: Complexity;
  useCase: string;
  sourceNote: string;
  version: number;
  isCustom: boolean;
  versions: PromptVersion[];
  createdAt: string;
  updatedAt: string;
}

export interface MasterPromptSpec {
  id: string;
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
  compiledSystemPrompt: string;
  compiledMasterPrompt: string;
  version: number;
  versions: Array<{
    version: number;
    compiledSystemPrompt: string;
    compiledMasterPrompt: string;
    changeNote: string;
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface InputProfile {
  id: string;
  name: string;
  description: string;
  values: Record<string, VariableValue>;
  updatedAt: string;
}

export interface WorkflowPack {
  id: string;
  name: string;
  description: string;
  categoryId: string | null;
  promptIds: string[];
}

export interface PromptFolder {
  id: string;
  name: string;
  description: string;
  createdAt: string;
}

export interface PromptVariablePreset {
  id: string;
  promptId: string;
  name: string;
  values: Record<string, VariableValue>;
  createdAt: string;
}

export interface PromptFixture {
  id: string;
  promptId: string;
  name: string;
  values: Record<string, VariableValue>;
  createdAt: string;
}

export interface FixtureRunResult {
  fixtureId: string;
  fixtureName: string;
  passed: boolean;
  latencyMs: number;
  outputTokens: number;
  outputText: string;
  checkResults: PromptCheckResult[];
  error?: string;
}

export interface SuiteRunRecord {
  id: string;
  promptId: string;
  version: number;
  model: string;
  passed: number;
  total: number;
  passRate: number;
  avgLatencyMs: number;
  results: FixtureRunResult[];
  ranAt: string;
}

export interface PlaygroundRun {
  id: string;
  promptId?: string;
  title: string;
  mode: 'live' | 'dry-run';
  model: string;
  thinkingLevel: string;
  systemPrompt: string;
  renderedPrompt: string;
  outputText: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  status: 'success' | 'rendered' | 'error';
  error?: string;
  createdAt: string;
}

export interface PlatformTarget {
  id: string;
  name: string;
  url: string;
  prefillParam: string | null;
  maxUrlChars: number;
  hint: string;
}

export type AppView =
  | 'library'
  | 'workflows'
  | 'playground'
  | 'wizard'
  | 'learn'
  | 'stacks'
  | 'admin';

export interface ToastItem {
  id: string;
  kind: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message?: string;
}

export interface LibrarySnapshot {
  format: 'promptarchitect-backup';
  version: 2;
  exportedAt: string;
  prompts: PromptItem[];
  favorites: string[];
  recentPromptIds?: string[];
  folders?: PromptFolder[];
  folderAssignments?: Record<string, string[]>;
  variablePresets?: Record<string, PromptVariablePreset[]>;
  testFixtures?: Record<string, PromptFixture[]>;
  suiteRuns?: SuiteRunRecord[];
  promptChecks?: Record<string, PromptCheck[]>;
  tests: PromptTestRecord[];
  masterPrompts: MasterPromptSpec[];
  profiles: InputProfile[];
  workflowPacks: WorkflowPack[];
  playgroundRuns: PlaygroundRun[];
  defaultPlatform: string;
  defaultProfileId: string | null;
  lastBackupAt?: string | null;
  changesSinceBackup?: number;
}
