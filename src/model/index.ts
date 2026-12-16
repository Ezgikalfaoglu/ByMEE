/**
 * Model gateway (BM-087, Berfin). Every part of Beemy that needs the language
 * model imports from here and uses the one shared gateway:
 *
 *   import { modelGateway } from '@/model';
 *   const { text } = await modelGateway().ask({ runId, purpose: 'parse', system, messages });
 *
 * Until `connectLive(serverUrl, accessCode)` (BM-089) runs, the shared gateway has no
 * transport and every call fails with "Live mode is not set up yet"; research mode never calls it.
 * Tests and the eval runner create their own gateway with `fakeModel` or a fixed model.
 */

import { createModelGateway, type ModelGateway } from './gateway';
import { TransportError, type ModelTransport } from './transport';

export { createModelGateway, ModelBudgetError, ModelSchemaError } from './gateway';
export type { AskRequest, AskResult, GatewayConfig, ModelCall, ModelGateway, RunModelRecord } from './gateway';
export { DEFAULT_MODEL, HARD_MODEL, PRICES, costOf, pickModel } from './models';
export type { HardReason, ModelId, Price, TokenUsage } from './models';
export { TransportError, fakeModel, serverTransport } from './transport';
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

export { connectLive, disconnectLive, serverIsUp, sessionToken } from './live';
export type { LiveSession } from './live';
