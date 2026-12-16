/**
 * The real model call (BM-089): the Claude API through the official Anthropic SDK.
 * Only the server imports this file; the key comes from the Worker secret.
 * The app's gateway (BM-087) already retries once, so the SDK does not retry here.
 */

import Anthropic from '@anthropic-ai/sdk';
import { UpstreamError, type ModelAnswer, type ModelRequest } from './handler';

export function anthropicModel(apiKey: string) {
  const client = new Anthropic({ apiKey, maxRetries: 0, timeout: 25_000 });

  return async (request: ModelRequest): Promise<ModelAnswer> => {
    let message: Anthropic.Message;
    try {
      message = await client.messages.create({
        model: request.model,
        max_tokens: request.maxTokens,
        // The fixed system prompt is marked for prompt caching (BM-087 nice to have).
        system: request.cacheSystem ? [{ type: 'text', text: request.system, cache_control: { type: 'ephemeral' } }] : request.system,
        messages: request.messages,
      });
    } catch (e) {
      // Most specific first; the app only needs to know what to do next.
      if (e instanceof Anthropic.RateLimitError) throw new UpstreamError('rate_limited', 'The model is busy, try again.');
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new UpstreamError('server_key', 'The server key is not valid.');
      if (e instanceof Anthropic.BadRequestError) throw new UpstreamError('bad_request', 'The model did not accept the request.');
      if (e instanceof Anthropic.APIConnectionError) throw new UpstreamError('unavailable', 'No connection to the model.');
      if (e instanceof Anthropic.APIError && (e.status ?? 0) >= 500) throw new UpstreamError('unavailable', 'The model service had an error.');
      if (e instanceof Anthropic.APIError && e.status === 402) throw new UpstreamError('server_key', 'The monthly limit of this key is reached.');
      throw new UpstreamError('unavailable', 'The model call failed.');
    }

    // Check the stop reason before reading the text: a refusal is not an answer.
    if (message.stop_reason === 'refusal') throw new UpstreamError('refused', 'The model declined this request.');

    const text = message.content
      .filter((block): block is Anthropic.TextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('');

    return {
      text,
      model: message.model,
      stopReason: message.stop_reason ?? 'end_turn',
      usage: {
        inputTokens: message.usage.input_tokens,
        outputTokens: message.usage.output_tokens,
        cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
      },
    };
  };
}
