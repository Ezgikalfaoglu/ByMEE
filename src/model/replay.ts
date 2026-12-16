/**
 * Record and replay of model answers (BM-090, Berfin; Ezgi's decision of 16 Dec for the 360 runs).
 *
 * A research run uses one fixed model (Haiku 5.5) and records every model answer on a "tape". The same
 * run can later be played back from its tape without calling the model: same requests → same answers,
 * so the run repeats exactly. This is how the runs are repeatable; the model's own sampling is left at
 * its default (Haiku 5.5 refuses other temperature values, and so does API version 2026-10-21 for every
 * model).
 *
 *   recording: researchGateway({ transport: serverTransport(...), tape })   → calls the model, fills the tape
 *   replay:    researchGateway({ replay: tape })                              → never calls the model
 *
 * A request that is not on the tape fails (not retried): the run is invalid and runs again in record
 * mode. It never falls back to the rules (BM-088 strict mode turns the failure into ModelRunInvalidError).
 */

import { createModelGateway, type ModelGateway } from './gateway';
import { DEFAULT_MODEL, type ModelId } from './models';
import { TransportError, type ModelTransport, type TransportRequest, type TransportResponse } from './transport';

/** The fixed model of every research run: the full model ID, never an alias of a family. */
export const RESEARCH_MODEL: ModelId = DEFAULT_MODEL; // 'claude-haiku-5-5'

/** One recorded answer. `key` is the request in a fixed form; the same request always gets the same key. */
export type TapeEntry = { key: string; request: TransportRequest; response: TransportResponse };

/** All model answers of one run, in order. Saved with the run record (JSON). */
export type ModelTape = { runId: string; model: ModelId; entries: TapeEntry[] };

export const newTape = (runId: string, model: ModelId = RESEARCH_MODEL): ModelTape => ({ runId, model, entries: [] });

/** The request in a fixed form: the same fields in the same order, nothing that changes between runs. */
export function requestKey(r: TransportRequest): string {
  return JSON.stringify([r.model, r.system, r.messages.map((m) => [m.role, m.content]), r.maxTokens, r.cacheSystem]);
}

/** Calls `inner` and writes every answer on the tape. */
export function recordingTransport(inner: ModelTransport, tape: ModelTape): ModelTransport {
  return async (request, signal) => {
    const response = await inner(request, signal);
    tape.entries.push({ key: requestKey(request), request: { ...request, messages: request.messages.map((m) => ({ ...m })) }, response: { ...response, usage: { ...response.usage } } });
    return response;
  };
}

/** A request the tape has no answer for. Not retryable: the run is invalid. */
export class NotOnTapeError extends TransportError {
  constructor(readonly runId: string) {
    super(`This request is not on the tape of run ${runId}; run it again in record mode.`, false);
    this.name = 'NotOnTapeError';
  }
}

/**
 * Answers from the tape only. Repeated identical requests get the recorded answers in their recorded
 * order (e.g. a schema retry), so the replay follows the recording step by step.
 */
export function replayTransport(tape: ModelTape): ModelTransport & { used: () => number } {
  const usedByKey = new Map<string, number>();
  let used = 0;
  const transport: ModelTransport = async (request) => {
    const key = requestKey(request);
    const n = usedByKey.get(key) ?? 0;
    const entry = tape.entries.filter((e) => e.key === key)[n];
    if (!entry) throw new NotOnTapeError(tape.runId);
    usedByKey.set(key, n + 1);
    used += 1;
    return { ...entry.response, usage: { ...entry.response.usage }, replayed: true };
  };
  return Object.assign(transport, { used: () => used });
}

/**
 * The gateway of a research run: always the fixed model, and either recording (with a transport to
 * the model, normally the Beemy server) or replaying a tape (no transport, no model call).
 */
export function researchGateway(
  options: { tape: ModelTape; transport: ModelTransport; replay?: false } | { replay: ModelTape },
  extra: { timeoutMs?: number; monthlyLimitUsd?: number; now?: () => Date } = {},
): ModelGateway {
  if ('replay' in options && options.replay) {
    return createModelGateway({ ...extra, fixedModel: options.replay.model, transport: replayTransport(options.replay), mode: () => 'research' });
  }
  const { tape, transport } = options as { tape: ModelTape; transport: ModelTransport };
  return createModelGateway({ ...extra, fixedModel: tape.model, transport: recordingTransport(transport, tape), mode: () => 'research' });
}
