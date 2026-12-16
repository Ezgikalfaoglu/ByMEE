/**
 * How the gateway reaches the language model (BM-087, Berfin).
 *
 * The app never holds the API key. In live mode it sends the request to our
 * own server (BM-089), which keeps the key in its secrets and calls the Claude
 * API with the official Anthropic SDK. In tests a fake model answers instead.
 * Both are a `ModelTransport`: one function, request in, answer out.
 */

import type { ModelId, TokenUsage } from './models';

export type ModelMessage = { role: 'user' | 'assistant'; content: string };

/** What the gateway sends. The server turns it into one Messages API request. */
export type TransportRequest = {
  model: ModelId;
  /** Fixed instructions. With `cacheSystem` the server marks them for prompt caching. */
  system: string;
  messages: ModelMessage[];
  maxTokens: number;
  cacheSystem: boolean;
};

export type TransportResponse = {
  text: string;
  /** The model that answered, as the API reports it (the version written in the run record). */
  model: string;
  stopReason: string;
  usage: TokenUsage;
  /** Set by the replay transport (BM-090): the answer comes from a recording. */
  replayed?: boolean;
};

export type ModelTransport = (request: TransportRequest, signal: AbortSignal) => Promise<TransportResponse>;

/** A failed call. `retryable` is true for time-outs, rate limits, server errors and lost connections. */
export class TransportError extends Error {
  constructor(message: string, readonly retryable: boolean, readonly status?: number) {
    super(message);
    this.name = 'TransportError';
  }
}

/**
 * Live mode: POST {baseUrl}/model with the session token (BM-089 builds the server).
 * Body and answer are plain JSON; the key and the SDK live only on the server.
 */
export function serverTransport(baseUrl: string, sessionToken: () => string | null): ModelTransport {
  return async (request, signal) => {
    const token = sessionToken();
    if (!token) throw new TransportError('No session: sign in to use live mode.', false, 401);
    let res: Response;
    try {
      res = await fetch(`${baseUrl.replace(/\/$/, '')}/model`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(request),
        signal,
      });
    } catch (e) {
      if (signal.aborted) throw new TransportError('The model did not answer in time.', true);
      throw new TransportError(`No connection to the server: ${(e as Error).message}`, true);
    }
    if (!res.ok) {
      const retryable = res.status === 429 || res.status >= 500;
      throw new TransportError(`Server answered ${res.status}`, retryable, res.status);
    }
    const body = (await res.json()) as Partial<TransportResponse>;
    if (typeof body.text !== 'string' || !body.usage) throw new TransportError('The server answer is not readable.', false, res.status);
    return {
      text: body.text,
      model: body.model ?? request.model,
      stopReason: body.stopReason ?? 'end_turn',
      usage: {
        inputTokens: body.usage.inputTokens ?? 0,
        outputTokens: body.usage.outputTokens ?? 0,
        cacheReadTokens: body.usage.cacheReadTokens ?? 0,
      },
    };
  };
}

/** Rough token count for the fake model: about 4 characters per token. */
const tokensOf = (text: string) => Math.max(1, Math.ceil(text.length / 4));

/**
 * Fake model for unit tests: `answer` decides the reply, token counts are
 * estimated from the text, nothing leaves the machine. `delayMs` and `fail`
 * let a test check the time-out and the retry.
 */
export function fakeModel(
  answer: (request: TransportRequest) => string,
  options: { delayMs?: number; fail?: (call: number) => TransportError | null; version?: (model: ModelId) => string } = {},
): ModelTransport & { calls: TransportRequest[] } {
  const calls: TransportRequest[] = [];
  const transport = (async (request: TransportRequest, signal: AbortSignal) => {
    calls.push(request);
    const failure = options.fail?.(calls.length);
    if (failure) throw failure;
    if (options.delayMs) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, options.delayMs);
        signal.addEventListener('abort', () => {
          clearTimeout(timer);
          reject(new TransportError('aborted', true));
        });
      });
    }
    const text = answer(request);
    const prompt = request.system + request.messages.map((m) => m.content).join('\n');
    return {
      text,
      model: options.version ? options.version(request.model) : request.model,
      stopReason: 'end_turn',
      usage: {
        inputTokens: request.cacheSystem && calls.length > 1 ? tokensOf(prompt) - tokensOf(request.system) : tokensOf(prompt),
        outputTokens: tokensOf(text),
        cacheReadTokens: request.cacheSystem && calls.length > 1 ? tokensOf(request.system) : 0,
      },
    };
  }) as ModelTransport & { calls: TransportRequest[] };
  transport.calls = calls;
  return transport;
}
