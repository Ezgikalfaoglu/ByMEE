/**
 * Which model Beemy uses and what it costs (BM-087, Berfin).
 * From the User Stories doc v6.3, section 5A "Model choice":
 *
 * - Default: Claude Haiku 5.5. Up to 100,000 prompt tokens it costs $0.10 per
 *   million input tokens and $0.50 per million output tokens; above that every
 *   rate is five times higher, so prompts stay short.
 * - Hard steps: Claude Sonnet 5.5 ($2 / $10 per million). Only when the plan must
 *   change after a trigger, when the request has a conflict, or when Haiku's output
 *   failed the schema check twice.
 * - Evaluation: one fixed model for the whole run set (see `fixedModel` in the gateway).
 */

export type ModelId = 'claude-haiku-5-5' | 'claude-sonnet-5-5';

/** Why a step may use the bigger model. Anything else stays on the default. */
export type HardReason = 'plan_change' | 'conflict' | 'schema_failed_twice';

export const DEFAULT_MODEL: ModelId = 'claude-haiku-5-5';
export const HARD_MODEL: ModelId = 'claude-sonnet-5-5';

/** Prices in US dollars per million tokens. Cache reads cost a tenth of normal input. */
export type Price = { input: number; output: number; cacheRead: number };

export const PRICES: Record<ModelId, { normal: Price; longPrompt?: Price; longPromptFrom?: number }> = {
  'claude-haiku-5-5': {
    normal: { input: 0.1, output: 0.5, cacheRead: 0.01 },
    // "above 100,000 tokens every rate is five times higher"
    longPrompt: { input: 0.5, output: 2.5, cacheRead: 0.05 },
    longPromptFrom: 100_000,
  },
  'claude-sonnet-5-5': {
    normal: { input: 2, output: 10, cacheRead: 0.2 },
  },
};

/** The model for one step: the bigger one only for a hard reason. */
export function pickModel(hard?: HardReason): ModelId {
  return hard ? HARD_MODEL : DEFAULT_MODEL;
}

export type TokenUsage = { inputTokens: number; outputTokens: number; cacheReadTokens: number };

/** Cost of one call in US dollars. The prompt size decides which Haiku price applies. */
export function costOf(model: ModelId, usage: TokenUsage): number {
  const table = PRICES[model];
  const promptTokens = usage.inputTokens + usage.cacheReadTokens;
  const price = table.longPrompt && table.longPromptFrom !== undefined && promptTokens > table.longPromptFrom ? table.longPrompt : table.normal;
  const dollars =
    (usage.inputTokens * price.input + usage.outputTokens * price.output + usage.cacheReadTokens * price.cacheRead) / 1_000_000;
  return Math.round(dollars * 1_000_000) / 1_000_000; // keep 6 decimals, so sums stay readable
}
