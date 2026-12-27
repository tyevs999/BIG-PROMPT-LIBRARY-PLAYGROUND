import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  INITIAL_PROFILES,
  INITIAL_WORKFLOW_PACKS,
  SEEDED_PROMPTS,
} from '../data/index.ts';
import type {
  Complexity,
  InputProfile,
  LibrarySnapshot,
  MasterPromptSpec,
  PlaygroundRun,
  PromptCheck,
  PromptFixture,
  PromptFolder,
  PromptItem,
  PromptTestRecord,
  PromptVariable,
  PromptVariablePreset,
  PromptVersion,
  SuiteRunRecord,
  VariableValue,
  WorkflowPack,
} from '../types.ts';

const STORAGE_KEY = 'pa_library_v2';
const THEME_KEY = 'pa_theme';

export interface ModelMeta {
  id: string;
  label: string;
  context: number;
  inputPerM: number;
  outputPerM: number;
  notes: string;
}

export interface ApiHealthState {
  checked: boolean;
  ok: boolean;
  apiReady: boolean;
  models: ModelMeta[];
}

interface PersistedState {
  version: 2;
  prompts: PromptItem[];
  favorites: string[];
  recentPromptIds: string[];
  folders: PromptFolder[];
  folderAssignments: Record<string, string[]>;
  variablePresets: Record<string, PromptVariablePreset[]>;
  testFixtures: Record<string, PromptFixture[]>;
  suiteRuns: SuiteRunRecord[];
  promptChecks: Record<string, PromptCheck[]>;
  tests: PromptTestRecord[];
  masterPrompts: MasterPromptSpec[];
  profiles: InputProfile[];
  workflowPacks: WorkflowPack[];
  playgroundRuns: PlaygroundRun[];
  defaultPlatform: string;
  defaultProfileId: string | null;
  lastBackupAt: string | null;
  changesSinceBackup: number;
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function compactTests(tests: PromptTestRecord[]): PromptTestRecord[] {
  return tests.slice(0, 120).map((t, idx) =>
    idx < 20
      ? t
      : {
          ...t,
          outputText: t.outputText.length > 600 ? `${t.outputText.slice(0, 600)}\n…(trimmed to save browser storage)` : t.outputText,
          renderedPrompt: t.renderedPrompt.length > 400 ? `${t.renderedPrompt.slice(0, 400)}…` : t.renderedPrompt,
        }
  );
}

function compactRuns(runs: PlaygroundRun[]): PlaygroundRun[] {
  return runs.slice(0, 30).map((r, idx) =>
    idx < 12
      ? r
      : {
          ...r,
          outputText: r.outputText.length > 600 ? `${r.outputText.slice(0, 600)}\n…(trimmed to save browser storage)` : r.outputText,
        }
  );
}

function compactSuiteRuns(runs: SuiteRunRecord[]): SuiteRunRecord[] {
  return runs.slice(0, 50).map((run, idx) =>
    idx < 15
      ? run
      : {
          ...run,
          results: run.results.map((r) => ({
            ...r,
            outputText: r.outputText.length > 400 ? `${r.outputText.slice(0, 400)}…` : r.outputText,
          })),
        }
  );
}

function createInitialState(): PersistedState {
  return {
    version: 2,
    prompts: SEEDED_PROMPTS,
    favorites: ['quick-ecommerce-marketplace', 'quick-company-website', 'dev-code-review'],
    recentPromptIds: [],
    folders: [
      {
        id: 'folder-daily',
        name: 'Daily Go-Tos',
        description: 'Prompts I reach for most often.',
        createdAt: '2026-12-27T09:00:00.000Z',
      },
    ],
    folderAssignments: {
      'quick-ecommerce-marketplace': ['folder-daily'],
      'quick-company-website': ['folder-daily'],
    },
    variablePresets: {},
    testFixtures: {},
    suiteRuns: [],
    promptChecks: {},
    tests: [],
    masterPrompts: [],
    profiles: INITIAL_PROFILES,
    workflowPacks: INITIAL_WORKFLOW_PACKS,
    playgroundRuns: [],
    defaultPlatform: 'chatgpt',
    defaultProfileId: null,
    lastBackupAt: null,
    changesSinceBackup: 0,
  };
}

function loadState(): PersistedState {
  const fallback = createInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!parsed || !Array.isArray(parsed.prompts) || parsed.prompts.length === 0) {
      return fallback;
    }

    // Idempotently retain seeded prompts if missing while keeping user edits/customs
    const existingIds = new Set(parsed.prompts.map((p) => p.id));
    const mergedPrompts = [...parsed.prompts];
    for (const seed of SEEDED_PROMPTS) {
      if (!existingIds.has(seed.id)) {
        mergedPrompts.push(seed);
      }
    }

    const existingPackIds = new Set(
      (Array.isArray(parsed.workflowPacks) ? parsed.workflowPacks : []).map((w) => w.id)
    );
    const mergedPacks = Array.isArray(parsed.workflowPacks) && parsed.workflowPacks.length > 0
      ? [...parsed.workflowPacks]
      : [...INITIAL_WORKFLOW_PACKS];
    if (Array.isArray(parsed.workflowPacks) && parsed.workflowPacks.length > 0) {
      for (const pack of INITIAL_WORKFLOW_PACKS) {
        if (!existingPackIds.has(pack.id)) {
          mergedPacks.unshift(pack);
        }
      }
    }

    return {
      version: 2,
      prompts: mergedPrompts,
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      recentPromptIds: Array.isArray(parsed.recentPromptIds) ? parsed.recentPromptIds.slice(0, 8) : [],
      folders: Array.isArray(parsed.folders) ? parsed.folders : fallback.folders,
      folderAssignments:
        parsed.folderAssignments && typeof parsed.folderAssignments === 'object' && !Array.isArray(parsed.folderAssignments)
          ? parsed.folderAssignments
          : {},
      variablePresets:
        parsed.variablePresets && typeof parsed.variablePresets === 'object' && !Array.isArray(parsed.variablePresets)
          ? parsed.variablePresets
          : {},
      testFixtures:
        parsed.testFixtures && typeof parsed.testFixtures === 'object' && !Array.isArray(parsed.testFixtures)
          ? parsed.testFixtures
          : {},
      suiteRuns: Array.isArray(parsed.suiteRuns) ? compactSuiteRuns(parsed.suiteRuns) : [],
      promptChecks:
        parsed.promptChecks && typeof parsed.promptChecks === 'object' && !Array.isArray(parsed.promptChecks)
          ? parsed.promptChecks
          : {},
      tests: Array.isArray(parsed.tests) ? compactTests(parsed.tests) : [],
      masterPrompts: Array.isArray(parsed.masterPrompts) ? parsed.masterPrompts : [],
      profiles: Array.isArray(parsed.profiles) && parsed.profiles.length > 0 ? parsed.profiles : INITIAL_PROFILES,
      workflowPacks: mergedPacks,
      playgroundRuns: Array.isArray(parsed.playgroundRuns) ? compactRuns(parsed.playgroundRuns) : [],
      defaultPlatform: typeof parsed.defaultPlatform === 'string' ? parsed.defaultPlatform : 'chatgpt',
      defaultProfileId: typeof parsed.defaultProfileId === 'string' ? parsed.defaultProfileId : null,
      lastBackupAt: typeof parsed.lastBackupAt === 'string' ? parsed.lastBackupAt : null,
      changesSinceBackup: typeof parsed.changesSinceBackup === 'number' ? parsed.changesSinceBackup : 0,
    };
  } catch {
    return fallback;
  }
}

export interface CreatePromptInput {
  categoryId: string;
  title: string;
  summary: string;
  body: string;
  systemPrompt: string;
  variables: PromptVariable[];
  tags: string[];
  complexity: Complexity;
  useCase: string;
  sourceNote?: string;
}

export interface UpdatePromptInput extends CreatePromptInput {
  changeNote: string;
}

export function useLibraryStore() {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [theme, setThemeState] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [apiHealth, setApiHealth] = useState<ApiHealthState>({
    checked: false,
    ok: false,
    apiReady: false,
    models: [
      {
        id: 'gemini-helium',
        label: 'Gemini Helium',
        context: 1_048_576,
        inputPerM: 0.15,
        outputPerM: 0.6,
        notes: 'Balanced reasoning and speed for everyday prompt testing.',
      },
      {
        id: 'gemini-3.5-flash-lite',
        label: 'Gemini 3.5 Flash Lite',
        context: 1_048_576,
        inputPerM: 0.08,
        outputPerM: 0.3,
        notes: 'Ultra-fast, lightweight model ideal for quick smoke tests.',
      },
    ],
  });

  // Persist library state
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage quota exceeded or blocked — keep working in memory
    }
  }, [state]);

  // Apply theme class to document element
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const checkApiHealth = useCallback(async () => {
    try {
      const res = await fetch('/api/health');
      if (!res.ok) throw new Error('Health request failed');
      const data = await res.json();
      setApiHealth({
        checked: true,
        ok: Boolean(data.ok),
        apiReady: Boolean(data.apiReady),
        models: Array.isArray(data.models) && data.models.length > 0 ? data.models : apiHealth.models,
      });
    } catch {
      setApiHealth((prev) => ({ ...prev, checked: true, ok: false, apiReady: false }));
    }
  }, []);

  useEffect(() => {
    void checkApiHealth();
  }, [checkApiHealth]);

  const setTheme = useCallback((next: 'light' | 'dark') => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const createPrompt = useCallback((input: CreatePromptInput): PromptItem => {
    const now = new Date().toISOString();
    const id = makeId('custom');
    const initialVersion: PromptVersion = {
      version: 1,
      title: input.title.trim(),
      summary: input.summary.trim(),
      body: input.body,
      systemPrompt: input.systemPrompt,
      variables: input.variables,
      changeNote: 'Initial custom version',
      createdAt: now,
    };
    const item: PromptItem = {
      id,
      categoryId: input.categoryId,
      title: input.title.trim(),
      summary: input.summary.trim(),
      body: input.body,
      systemPrompt: input.systemPrompt,
      variables: input.variables,
      tags: input.tags,
      recommendedModels: ['gemini-helium', 'gemini-3.5-flash-lite'],
      complexity: input.complexity,
      useCase: input.useCase.trim() || 'Custom workflow',
      sourceNote: input.sourceNote?.trim() || 'Custom prompt created in workspace.',
      version: 1,
      isCustom: true,
      versions: [initialVersion],
      createdAt: now,
      updatedAt: now,
    };
    setState((prev) => ({
      ...prev,
      prompts: [item, ...prev.prompts],
      changesSinceBackup: prev.changesSinceBackup + 1,
    }));
    return item;
  }, []);

  const updatePrompt = useCallback((promptId: string, input: UpdatePromptInput): PromptItem | null => {
    let updatedItem: PromptItem | null = null;
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      changesSinceBackup: prev.changesSinceBackup + 1,
      prompts: prev.prompts.map((p) => {
        if (p.id !== promptId) return p;
        const nextVersion = p.version + 1;
        const snap: PromptVersion = {
          version: nextVersion,
          title: input.title.trim(),
          summary: input.summary.trim(),
          body: input.body,
          systemPrompt: input.systemPrompt,
          variables: input.variables,
          changeNote: input.changeNote.trim() || `Updated to v${nextVersion}`,
          createdAt: now,
        };
        updatedItem = {
          ...p,
          categoryId: input.categoryId,
          title: input.title.trim(),
          summary: input.summary.trim(),
          body: input.body,
          systemPrompt: input.systemPrompt,
          variables: input.variables,
          tags: input.tags,
          complexity: input.complexity,
          useCase: input.useCase.trim() || p.useCase,
          version: nextVersion,
          versions: [snap, ...p.versions],
          updatedAt: now,
        };
        return updatedItem;
      }),
    }));
    return updatedItem;
  }, []);

  const restorePromptVersion = useCallback((promptId: string, targetVersion: number) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      prompts: prev.prompts.map((p) => {
        if (p.id !== promptId) return p;
        const found = p.versions.find((v) => v.version === targetVersion);
        if (!found) return p;
        const nextVersion = p.version + 1;
        const snap: PromptVersion = {
          version: nextVersion,
          title: found.title,
          summary: found.summary,
          body: found.body,
          systemPrompt: found.systemPrompt,
          variables: found.variables,
          changeNote: `Restored from v${targetVersion}`,
          createdAt: now,
        };
        return {
          ...p,
          title: found.title,
          summary: found.summary,
          body: found.body,
          systemPrompt: found.systemPrompt,
          variables: found.variables,
          version: nextVersion,
          versions: [snap, ...p.versions],
          updatedAt: now,
        };
      }),
    }));
  }, []);

  const duplicatePrompt = useCallback((promptId: string): PromptItem | null => {
    let created: PromptItem | null = null;
    const now = new Date().toISOString();
    setState((prev) => {
      const src = prev.prompts.find((p) => p.id === promptId);
      if (!src) return prev;
      const title = `${src.title} (Fork)`;
      const id = makeId('fork');
      created = {
        ...src,
        id,
        title,
        isCustom: true,
        sourceNote: `Forked from ${src.title} (v${src.version}).`,
        version: 1,
        versions: [
          {
            version: 1,
            title,
            summary: src.summary,
            body: src.body,
            systemPrompt: src.systemPrompt,
            variables: JSON.parse(JSON.stringify(src.variables)) as PromptVariable[],
            changeNote: `Forked from ${src.id} v${src.version}`,
            createdAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      return { ...prev, prompts: [created, ...prev.prompts] };
    });
    return created;
  }, []);

  const deletePrompt = useCallback((promptId: string) => {
    setState((prev) => ({
      ...prev,
      prompts: prev.prompts.filter((p) => p.id !== promptId),
      favorites: prev.favorites.filter((id) => id !== promptId),
      tests: prev.tests.filter((t) => t.promptId !== promptId),
    }));
  }, []);

  const toggleFavorite = useCallback((promptId: string) => {
    setState((prev) => {
      const exists = prev.favorites.includes(promptId);
      return {
        ...prev,
        favorites: exists
          ? prev.favorites.filter((id) => id !== promptId)
          : [...prev.favorites, promptId],
      };
    });
  }, []);

  const markPromptOpened = useCallback((promptId: string) => {
    setState((prev) => {
      const next = [promptId, ...prev.recentPromptIds.filter((id) => id !== promptId)].slice(0, 8);
      if (prev.recentPromptIds[0] === promptId) return prev;
      return { ...prev, recentPromptIds: next };
    });
  }, []);

  const savePromptChecks = useCallback((promptId: string, checks: PromptCheck[]) => {
    setState((prev) => ({
      ...prev,
      promptChecks: {
        ...prev.promptChecks,
        [promptId]: checks,
      },
    }));
  }, []);

  const recordTest = useCallback((record: Omit<PromptTestRecord, 'id'>): PromptTestRecord => {
    const item: PromptTestRecord = { ...record, id: makeId('test') };
    setState((prev) => ({ ...prev, tests: compactTests([item, ...prev.tests]) }));
    return item;
  }, []);

  const rateTest = useCallback((testId: string, rating: 'good' | 'needs-work' | undefined) => {
    setState((prev) => ({
      ...prev,
      tests: prev.tests.map((t) => (t.id === testId ? { ...t, rating } : t)),
    }));
  }, []);

  const addPlaygroundRun = useCallback((run: Omit<PlaygroundRun, 'id'>) => {
    const item: PlaygroundRun = { ...run, id: makeId('run') };
    setState((prev) => ({
      ...prev,
      playgroundRuns: compactRuns([item, ...prev.playgroundRuns]),
    }));
    return item;
  }, []);

  const clearPlaygroundRuns = useCallback(() => {
    setState((prev) => ({ ...prev, playgroundRuns: [] }));
  }, []);

  const saveMasterPrompt = useCallback(
    (
      spec: Omit<MasterPromptSpec, 'id' | 'version' | 'versions' | 'createdAt' | 'updatedAt'>,
      existingId?: string,
      changeNote = 'Saved master prompt'
    ): MasterPromptSpec => {
      const now = new Date().toISOString();
      let saved!: MasterPromptSpec;
      setState((prev) => {
        if (existingId) {
          const found = prev.masterPrompts.find((m) => m.id === existingId);
          if (found) {
            const nextVersion = found.version + 1;
            saved = {
              ...found,
              ...spec,
              version: nextVersion,
              versions: [
                {
                  version: nextVersion,
                  compiledSystemPrompt: spec.compiledSystemPrompt,
                  compiledMasterPrompt: spec.compiledMasterPrompt,
                  changeNote: changeNote.trim() || `Updated to v${nextVersion}`,
                  createdAt: now,
                },
                ...found.versions,
              ],
              updatedAt: now,
            };
            return {
              ...prev,
              masterPrompts: prev.masterPrompts.map((m) => (m.id === existingId ? saved : m)),
            };
          }
        }
        saved = {
          ...spec,
          id: makeId('master'),
          version: 1,
          versions: [
            {
              version: 1,
              compiledSystemPrompt: spec.compiledSystemPrompt,
              compiledMasterPrompt: spec.compiledMasterPrompt,
              changeNote: changeNote.trim() || 'Initial version',
              createdAt: now,
            },
          ],
          createdAt: now,
          updatedAt: now,
        };
        return { ...prev, masterPrompts: [saved, ...prev.masterPrompts] };
      });
      return saved;
    },
    []
  );

  const restoreMasterVersion = useCallback((masterId: string, targetVersion: number) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      masterPrompts: prev.masterPrompts.map((m) => {
        if (m.id !== masterId) return m;
        const found = m.versions.find((v) => v.version === targetVersion);
        if (!found) return m;
        const nextVersion = m.version + 1;
        return {
          ...m,
          compiledSystemPrompt: found.compiledSystemPrompt,
          compiledMasterPrompt: found.compiledMasterPrompt,
          version: nextVersion,
          versions: [
            {
              version: nextVersion,
              compiledSystemPrompt: found.compiledSystemPrompt,
              compiledMasterPrompt: found.compiledMasterPrompt,
              changeNote: `Restored from v${targetVersion}`,
              createdAt: now,
            },
            ...m.versions,
          ],
          updatedAt: now,
        };
      }),
    }));
  }, []);

  const deleteMasterPrompt = useCallback((masterId: string) => {
    setState((prev) => ({
      ...prev,
      masterPrompts: prev.masterPrompts.filter((m) => m.id !== masterId),
    }));
  }, []);

  const saveProfile = useCallback((profile: Omit<InputProfile, 'id' | 'updatedAt'>, existingId?: string) => {
    const now = new Date().toISOString();
    setState((prev) => {
      if (existingId && prev.profiles.some((p) => p.id === existingId)) {
        return {
          ...prev,
          profiles: prev.profiles.map((p) =>
            p.id === existingId ? { ...p, ...profile, updatedAt: now } : p
          ),
        };
      }
      const next: InputProfile = { ...profile, id: makeId('prof'), updatedAt: now };
      return { ...prev, profiles: [...prev.profiles, next] };
    });
  }, []);

  const deleteProfile = useCallback((profileId: string) => {
    setState((prev) => ({
      ...prev,
      profiles: prev.profiles.filter((p) => p.id !== profileId),
      defaultProfileId: prev.defaultProfileId === profileId ? null : prev.defaultProfileId,
    }));
  }, []);

  const saveWorkflowPack = useCallback((pack: Omit<WorkflowPack, 'id'>, existingId?: string) => {
    setState((prev) => {
      if (existingId && prev.workflowPacks.some((w) => w.id === existingId)) {
        return {
          ...prev,
          workflowPacks: prev.workflowPacks.map((w) =>
            w.id === existingId ? { ...w, ...pack } : w
          ),
        };
      }
      return {
        ...prev,
        workflowPacks: [...prev.workflowPacks, { ...pack, id: makeId('pack') }],
      };
    });
  }, []);

  const deleteWorkflowPack = useCallback((packId: string) => {
    setState((prev) => ({
      ...prev,
      workflowPacks: prev.workflowPacks.filter((w) => w.id !== packId),
    }));
  }, []);

  const createFolder = useCallback((name: string, description = ''): PromptFolder => {
    const folder: PromptFolder = {
      id: makeId('folder'),
      name: name.trim(),
      description: description.trim(),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      folders: [...prev.folders, folder],
      changesSinceBackup: prev.changesSinceBackup + 1,
    }));
    return folder;
  }, []);

  const deleteFolder = useCallback((folderId: string) => {
    setState((prev) => {
      const nextAssignments: Record<string, string[]> = {};
      for (const [pid, fids] of Object.entries(prev.folderAssignments)) {
        const filtered = fids.filter((id) => id !== folderId);
        if (filtered.length > 0) nextAssignments[pid] = filtered;
      }
      return {
        ...prev,
        folders: prev.folders.filter((f) => f.id !== folderId),
        folderAssignments: nextAssignments,
        changesSinceBackup: prev.changesSinceBackup + 1,
      };
    });
  }, []);

  const togglePromptInFolder = useCallback((promptId: string, folderId: string) => {
    setState((prev) => {
      const existing = prev.folderAssignments[promptId] || [];
      const has = existing.includes(folderId);
      const next = has ? existing.filter((id) => id !== folderId) : [...existing, folderId];
      return {
        ...prev,
        folderAssignments: {
          ...prev.folderAssignments,
          [promptId]: next,
        },
        changesSinceBackup: prev.changesSinceBackup + 1,
      };
    });
  }, []);

  const saveVariablePreset = useCallback(
    (promptId: string, name: string, values: Record<string, VariableValue>) => {
      const preset: PromptVariablePreset = {
        id: makeId('preset'),
        promptId,
        name: name.trim(),
        values: JSON.parse(JSON.stringify(values)) as Record<string, VariableValue>,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        variablePresets: {
          ...prev.variablePresets,
          [promptId]: [preset, ...(prev.variablePresets[promptId] || [])],
        },
        changesSinceBackup: prev.changesSinceBackup + 1,
      }));
      return preset;
    },
    []
  );

  const deleteVariablePreset = useCallback((promptId: string, presetId: string) => {
    setState((prev) => ({
      ...prev,
      variablePresets: {
        ...prev.variablePresets,
        [promptId]: (prev.variablePresets[promptId] || []).filter((p) => p.id !== presetId),
      },
      changesSinceBackup: prev.changesSinceBackup + 1,
    }));
  }, []);

  const saveTestFixture = useCallback(
    (promptId: string, name: string, values: Record<string, VariableValue>) => {
      const fixture: PromptFixture = {
        id: makeId('fix'),
        promptId,
        name: name.trim(),
        values: JSON.parse(JSON.stringify(values)) as Record<string, VariableValue>,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        testFixtures: {
          ...prev.testFixtures,
          [promptId]: [...(prev.testFixtures[promptId] || []), fixture],
        },
        changesSinceBackup: prev.changesSinceBackup + 1,
      }));
      return fixture;
    },
    []
  );

  const deleteTestFixture = useCallback((promptId: string, fixtureId: string) => {
    setState((prev) => ({
      ...prev,
      testFixtures: {
        ...prev.testFixtures,
        [promptId]: (prev.testFixtures[promptId] || []).filter((f) => f.id !== fixtureId),
      },
      changesSinceBackup: prev.changesSinceBackup + 1,
    }));
  }, []);

  const recordSuiteRun = useCallback((run: Omit<SuiteRunRecord, 'id'>): SuiteRunRecord => {
    const saved: SuiteRunRecord = { ...run, id: makeId('suite') };
    setState((prev) => ({
      ...prev,
      suiteRuns: compactSuiteRuns([saved, ...prev.suiteRuns]),
      changesSinceBackup: prev.changesSinceBackup + 1,
    }));
    return saved;
  }, []);

  const markBackupDone = useCallback(() => {
    const now = new Date().toISOString();
    setState((prev) => ({ ...prev, lastBackupAt: now, changesSinceBackup: 0 }));
  }, []);

  const setDefaultPlatform = useCallback((platformId: string) => {
    setState((prev) => ({ ...prev, defaultPlatform: platformId }));
  }, []);

  const setDefaultProfileId = useCallback((profileId: string | null) => {
    setState((prev) => ({ ...prev, defaultProfileId: profileId }));
  }, []);

  const exportSnapshot = useCallback((): LibrarySnapshot => {
    const now = new Date().toISOString();
    setState((prev) => ({ ...prev, lastBackupAt: now, changesSinceBackup: 0 }));
    return {
      format: 'promptarchitect-backup',
      version: 2,
      exportedAt: now,
      prompts: state.prompts,
      favorites: state.favorites,
      recentPromptIds: state.recentPromptIds,
      folders: state.folders,
      folderAssignments: state.folderAssignments,
      variablePresets: state.variablePresets,
      testFixtures: state.testFixtures,
      suiteRuns: state.suiteRuns,
      promptChecks: state.promptChecks,
      tests: state.tests,
      masterPrompts: state.masterPrompts,
      profiles: state.profiles,
      workflowPacks: state.workflowPacks,
      playgroundRuns: state.playgroundRuns,
      defaultPlatform: state.defaultPlatform,
      defaultProfileId: state.defaultProfileId,
      lastBackupAt: now,
      changesSinceBackup: 0,
    };
  }, [state]);

  const importSnapshot = useCallback((rawJson: string): { ok: boolean; message: string } => {
    try {
      const data = JSON.parse(rawJson) as Partial<LibrarySnapshot>;
      if (!data || data.format !== 'promptarchitect-backup' || !Array.isArray(data.prompts)) {
        return { ok: false, message: 'This file is not a valid PromptArchitect backup.' };
      }
      const now = new Date().toISOString();
      setState({
        version: 2,
        prompts: data.prompts,
        favorites: Array.isArray(data.favorites) ? data.favorites : [],
        recentPromptIds: Array.isArray(data.recentPromptIds) ? data.recentPromptIds.slice(0, 8) : [],
        folders: Array.isArray(data.folders) ? data.folders : [],
        folderAssignments:
          data.folderAssignments && typeof data.folderAssignments === 'object' && !Array.isArray(data.folderAssignments)
            ? data.folderAssignments
            : {},
        variablePresets:
          data.variablePresets && typeof data.variablePresets === 'object' && !Array.isArray(data.variablePresets)
            ? data.variablePresets
            : {},
        testFixtures:
          data.testFixtures && typeof data.testFixtures === 'object' && !Array.isArray(data.testFixtures)
            ? data.testFixtures
            : {},
        suiteRuns: Array.isArray(data.suiteRuns) ? compactSuiteRuns(data.suiteRuns) : [],
        promptChecks:
          data.promptChecks && typeof data.promptChecks === 'object' && !Array.isArray(data.promptChecks)
            ? data.promptChecks
            : {},
        tests: Array.isArray(data.tests) ? compactTests(data.tests) : [],
        masterPrompts: Array.isArray(data.masterPrompts) ? data.masterPrompts : [],
        profiles: Array.isArray(data.profiles) ? data.profiles : INITIAL_PROFILES,
        workflowPacks: Array.isArray(data.workflowPacks) ? data.workflowPacks : INITIAL_WORKFLOW_PACKS,
        playgroundRuns: Array.isArray(data.playgroundRuns) ? compactRuns(data.playgroundRuns) : [],
        defaultPlatform: typeof data.defaultPlatform === 'string' ? data.defaultPlatform : 'chatgpt',
        defaultProfileId: typeof data.defaultProfileId === 'string' ? data.defaultProfileId : null,
        lastBackupAt: now,
        changesSinceBackup: 0,
      });
      return { ok: true, message: `Imported ${data.prompts.length} prompts and workspace history.` };
    } catch {
      return { ok: false, message: 'Could not parse JSON backup file.' };
    }
  }, []);

  const resetLibrary = useCallback(() => {
    const fresh = createInitialState();
    setState(fresh);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore
    }
  }, []);

  const favoriteSet = useMemo(() => new Set(state.favorites), [state.favorites]);

  const latestTestByPrompt = useMemo(() => {
    const map = new Map<string, PromptTestRecord>();
    for (const t of state.tests) {
      if (!map.has(t.promptId)) {
        map.set(t.promptId, t);
      }
    }
    return map;
  }, [state.tests]);

  const storageKb = useMemo(() => {
    try {
      return Math.round((JSON.stringify(state).length / 1024) * 10) / 10;
    } catch {
      return 0;
    }
  }, [state]);

  const backupNudge = useMemo(() => {
    const stale =
      Boolean(state.lastBackupAt) &&
      Date.now() - new Date(state.lastBackupAt as string).getTime() > 7 * 24 * 60 * 60 * 1000;
    return state.changesSinceBackup >= 5 || (stale && state.changesSinceBackup > 0);
  }, [state.changesSinceBackup, state.lastBackupAt]);

  return {
    ...state,
    theme,
    setTheme,
    toggleTheme,
    apiHealth,
    checkApiHealth,
    favoriteSet,
    latestTestByPrompt,
    storageKb,
    backupNudge,
    createPrompt,
    updatePrompt,
    restorePromptVersion,
    duplicatePrompt,
    deletePrompt,
    toggleFavorite,
    markPromptOpened,
    savePromptChecks,
    recordTest,
    rateTest,
    addPlaygroundRun,
    clearPlaygroundRuns,
    saveMasterPrompt,
    restoreMasterVersion,
    deleteMasterPrompt,
    saveProfile,
    deleteProfile,
    saveWorkflowPack,
    deleteWorkflowPack,
    createFolder,
    deleteFolder,
    togglePromptInFolder,
    saveVariablePreset,
    deleteVariablePreset,
    saveTestFixture,
    deleteTestFixture,
    recordSuiteRun,
    markBackupDone,
    setDefaultPlatform,
    setDefaultProfileId,
    exportSnapshot,
    importSnapshot,
    resetLibrary,
  };
}
