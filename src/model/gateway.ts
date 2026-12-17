/**
 * Model gateway (BM-087, Berfin): the one place that calls the language model.
 *
 * Every part of Beemy (parser and planner BM-088, live tools later) asks the
 * model through `gateway.ask()`. The gateway:
 *   1. picks the model: Haiku 5.5, or Sonnet 5.5 for a hard step; in an
 *      evaluation run set one fixed model for everything (`fixedModel`);
 *   2. stops before the call when the monthly limit is reached;
 *   3. waits at most `timeoutMs` and tries once more on a time-out, a rate
 *      limit, a server error or a lost connection;
 *   4. writes every call into the run's model record (model id and version,
 *      tokens, cost) and adds the cost to the month.
 * `askJson()` also checks the answer: if Haiku's output fails the check twice,
 * the third try goes to Sonnet ("schema check failed twice").
 * The API key is never here; the transport decides where the call goes.
 *
 * BM-090: every record line also has the mode (research or live), the prompt version and whether the
 * answer was replayed from a recording (replay.ts). Replayed answers cost nothing this month.
 */

import { DEFAULT_MODEL, HARD_MODEL, costOf, pickModel, type HardReason, type ModelId, type TokenUsage } from './models';
import { getMode, type Mode } from '@/execution/mode';
import { TransportError, type ModelMessage, type ModelTransport, type TransportResponse } from './transport';

export type GatewayConfig = {
  transport: ModelTransport;
  /** Seconds before a call counts as timed out (default 30). */
  timeoutMs?: number;
  /** Monthly spending limit in US dollars (default 10). */
  monthlyLimitUsd?: number;
  /** Evaluation: one model for the whole run set, written in every run record. */
  fixedModel?: ModelId;
  now?: () => Date;
  /** The mode written in every record line (default: the app's mode switch). */
  mode?: () => Mode;
};

export type AskRequest = {
  /** The run (task or evaluation run) the call belongs to; its record collects the calls. */
  runId: string;
  /** What the call is for, e.g. 'parse', 'plan', 'reply'. Shown in the record. */
  purpose: string;
  system: string;
  messages: ModelMessage[];
  maxTokens?: number;
  /** Plan change after a trigger, or a conflict in the request: use the bigger model. */
  hard?: Extract<HardReason, 'plan_change' | 'conflict'>;
  /** Mark the fixed system prompt for prompt caching (nice to have). Default true. */
  cacheSystem?: boolean;
  /** Version of the fixed prompt, for the run record (BM-088 PROMPT_VERSIONS). */
  promptVersion?: string;
};

/** One line of a run's model record. */
export type ModelCall = {
  at: string;
  purpose: string;
  model: ModelId;
  /** The version the API reported for this call. */
  version: string;
  attempts: number;
  hardReason: HardReason | null;
  usage: TokenUsage;
  costUsd: number;
  /** BM-090: research or live when the call ran. */
  mode: Mode;
  promptVersion: string | null;
  /** True when the answer came from a recording, not from the model. */
  replayed: boolean;
  /** Why the model stopped ('end_turn', 'max_tokens'…): a cut-off answer is not a whole answer. */
  stopReason?: string;
};

/** What a run record gets from the gateway: model ids and versions, token counts and cost. */
export type RunModelRecord = {
  runId: string;
  /** The mode of the run (of its first call), or the current mode when nothing was called. */
  mode: Mode;
  models: { id: ModelId; version: string }[];
  calls: ModelCall[];
  totals: TokenUsage & { costUsd: number };
};

export type AskResult = { text: string; call: ModelCall };

/** The monthly limit is reached; nothing was sent. */
export class ModelBudgetError extends Error {
  constructor(readonly spentUsd: number, readonly limitUsd: number) {
    super(`Monthly model limit reached ($${spentUsd.toFixed(2)} of $${limitUsd.toFixed(2)}).`);
    this.name = 'ModelBudgetError';
  }
}

/** Haiku's answer failed the check twice and Sonnet's too. */
export class ModelSchemaError extends Error {
  constructor(readonly lastText: string) {
    super('The model answer did not pass the check.');
    this.name = 'ModelSchemaError';
  }
}

const round6 = (n: number) => Math.round(n * 1_000_000) / 1_000_000;
const monthOf = (d: Date) => d.toISOString().slice(0, 7); // "2026-12"

export function createModelGateway(config: GatewayConfig) {
  const timeoutMs = config.timeoutMs ?? 30_000;
  const monthlyLimitUsd = config.monthlyLimitUsd ?? 10;
  const now = config.now ?? (() => new Date());
  const modeNow = config.mode ?? getMode;
  const records = new Map<string, ModelCall[]>();
  const spentByMonth = new Map<string, number>();

  /** One transport call with the time-out. */
  async function callOnce(model: ModelId, request: AskRequest): Promise<TransportResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await config.transport(
        {
          model,
          system: request.system,
          messages: request.messages,
          maxTokens: request.maxTokens ?? 2048,
          cacheSystem: request.cacheSystem ?? true,
        },
        controller.signal,
      );
    } catch (e) {
      if (controller.signal.aborted) throw new TransportError('The model did not answer in time.', true);
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  /** The call plus one retry when it makes sense; writes the record line. */
  async function send(model: ModelId, request: AskRequest, hardReason: HardReason | null): Promise<AskResult> {
    const month = monthOf(now());
    const spent = spentByMonth.get(month) ?? 0;
    if (spent >= monthlyLimitUsd) throw new ModelBudgetError(spent, monthlyLimitUsd);

    let attempts = 0;
    let response: TransportResponse | null = null;
    while (!response) {
      attempts += 1;
      try {
        response = await callOnce(model, request);
      } catch (e) {
        const retryable = e instanceof TransportError && e.retryable;
        if (!retryable || attempts >= 2) throw e;
      }
    }

    const costUsd = costOf(model, response.usage);
    const replayed = response.replayed === true;
    // A replayed answer was paid when it was recorded; it does not count this month again.
    if (!replayed) spentByMonth.set(month, round6(spent + costUsd));
    const call: ModelCall = {
      at: now().toISOString(),
      purpose: request.purpose,
      model,
      version: response.model,
      attempts,
      hardReason,
      usage: response.usage,
      costUsd,
      stopReason: response.stopReason,
      mode: modeNow(),
      promptVersion: request.promptVersion ?? null,
      replayed,
    };
    records.set(request.runId, [...(records.get(request.runId) ?? []), call]);
    return { text: response.text, call };
  }

  /** The model for a call: the fixed one in an evaluation, otherwise Haiku or Sonnet for a hard step. */
  const modelFor = (hard?: HardReason): ModelId => config.fixedModel ?? pickModel(hard);

  /**
   * The tries of askJson, in order:
   * - normal step: Haiku, Haiku, then Sonnet ("schema check failed twice");
   * - hard step (already Sonnet) or a fixed evaluation model: the same model twice.
   */
  function triesFor(hard?: AskRequest['hard']): [ModelId, HardReason | null][] {
    const first = modelFor(hard);
    if (config.fixedModel || first === HARD_MODEL) return [[first, hard ?? null], [first, hard ?? null]];
    return [[first, null], [first, null], [HARD_MODEL, 'schema_failed_twice']];
  }

  return {
    /** Ask the model; returns the text and the record line. */
    ask(request: AskRequest): Promise<AskResult> {
      return send(modelFor(request.hard), request, request.hard ?? null);
    },

    /**
     * Ask for an answer that must pass `check` (e.g. a JSON schema). Haiku gets
     * two tries; if both fail, Sonnet gets one ("schema check failed twice").
     * With a fixed model all three tries use that model.
     */
    async askJson<T>(request: AskRequest, check: (text: string) => T | null): Promise<{ value: T; call: ModelCall }> {
      const tries = triesFor(request.hard);
      let lastText = '';
      for (const [model, reason] of tries) {
        const { text, call } = await send(model, request, reason);
        const value = check(text);
        if (value !== null) return { value, call };
        lastText = text;
      }
      throw new ModelSchemaError(lastText);
    },

    /** Model ids and versions, token counts and cost of one run, for its run record. */
    runRecord(runId: string): RunModelRecord {
      const calls = records.get(runId) ?? [];
      const models: { id: ModelId; version: string }[] = [];
      for (const c of calls) if (!models.some((m) => m.id === c.model && m.version === c.version)) models.push({ id: c.model, version: c.version });
      const totals = calls.reduce(
        (sum, c) => ({
          inputTokens: sum.inputTokens + c.usage.inputTokens,
          outputTokens: sum.outputTokens + c.usage.outputTokens,
          cacheReadTokens: sum.cacheReadTokens + c.usage.cacheReadTokens,
          costUsd: round6(sum.costUsd + c.costUsd),
        }),
        { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, costUsd: 0 },
      );
      return { runId, mode: calls[0]?.mode ?? modeNow(), models, calls: calls.map((c) => ({ ...c, usage: { ...c.usage } })), totals };
    },

    /** Nice to have: cost per run for a run set, plus the total and the average. */
    costReport(runIds: string[]) {
      const runs = runIds.map((id) => ({ runId: id, costUsd: this.runRecord(id).totals.costUsd }));
      const totalUsd = round6(runs.reduce((s, r) => s + r.costUsd, 0));
      return { runs, totalUsd, averageUsd: runs.length ? round6(totalUsd / runs.length) : 0 };
    },

    /** Spent this month and the limit, e.g. for a dev screen. */
    monthlySpend(): { month: string; spentUsd: number; limitUsd: number } {
      const month = monthOf(now());
      return { month, spentUsd: spentByMonth.get(month) ?? 0, limitUsd: monthlyLimitUsd };
    },
  };
}

export type ModelGateway = ReturnType<typeof createModelGateway>;

export { DEFAULT_MODEL, HARD_MODEL };
