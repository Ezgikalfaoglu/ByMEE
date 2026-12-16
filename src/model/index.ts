/**
 * Model gateway (BM-087, Berfin). Every part of Beemy that needs the language
 * model imports from here and uses the one shared gateway:
 *
 *   import { modelGateway } from '@/model';
 *   const { text } = await modelGateway().ask({ runId, purpose: 'parse', system, messages });
 *
 * Only the parser and the planner (BM-088) call the model; authority checks and the executor stay rule based.
 *
 * Modes (BM-090, src/execution/mode.ts):
 * - live (the app with a session, `connectLive`): the shared gateway goes to the Beemy server (BM-089).
 * - research (the 360 evaluation runs, Ezgi 16 Dec, v6.3 5A): the model IS used, through
 *   `researchGateway()` — one fixed model, every answer recorded on the run's tape, and the run can be
 *   replayed from the tape without calling the model. A model problem makes the run invalid; it never
 *   falls back to the rules. Rules only stays as the Jest/CI regression check, not part of the 360.
 * Until `connectLive(serverUrl, accessCode)` runs, the shared gateway has no transport and every call
 * fails with "Live mode is not set up yet".
 */

import { createModelGateway, type ModelGateway } from './gateway';
import { TransportError, type ModelTransport } from './transport';

export { createModelGateway, ModelBudgetError, ModelSchemaError } from './gateway';
export type { AskRequest, AskResult, GatewayConfig, ModelCall, ModelGateway, RunModelRecord } from './gateway';
export { DEFAULT_MODEL, HARD_MODEL, PRICES, costOf, pickModel } from './models';
export type { HardReason, ModelId, Price, TokenUsage } from './models';
export { TransportError, fakeModel, serverTransport } from './transport';
export { NotOnTapeError, RESEARCH_MODEL, newTape, recordingTransport, replayTransport, requestKey, researchGateway } from './replay';
export type { ModelTape, TapeEntry } from './replay';
export type { ModelMessage, ModelTransport, TransportRequest, TransportResponse } from './transport';

const notSetUp: ModelTransport = async () => {
  throw new TransportError('Live mode is not set up yet (the server comes with BM-089).', false);
};

let shared: ModelGateway = createModelGateway({ transport: notSetUp });

/** The one gateway of the app. */
export function modelGateway(): ModelGateway {
  return shared;
}

/** Live mode (BM-089/BM-090) and tests set the shared gateway here. */
export function setModelGateway(gateway: ModelGateway) {
  shared = gateway;
}

export { connectLive, currentLiveSession, disconnectLive, liveServer, restoreLive, serverIsUp, sessionToken, subscribeLive } from './live';
export type { LiveSession } from './live';
