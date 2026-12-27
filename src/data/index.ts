import { CATEGORIES, INITIAL_PROFILES, INITIAL_WORKFLOW_PACKS } from './categories.ts';
import { hydratePrompts, RAW_PROMPTS_PART_1 } from './promptsPart1.ts';
import { RAW_PROMPTS_PART_2 } from './promptsPart2.ts';
import { RAW_PROMPTS_QUICK_STARTS } from './promptsQuickStarts.ts';
import type { PromptItem } from '../types.ts';

export const SEEDED_PROMPTS: PromptItem[] = hydratePrompts([
  ...RAW_PROMPTS_QUICK_STARTS,
  ...RAW_PROMPTS_PART_1,
  ...RAW_PROMPTS_PART_2,
]);

export { CATEGORIES, INITIAL_PROFILES, INITIAL_WORKFLOW_PACKS };
