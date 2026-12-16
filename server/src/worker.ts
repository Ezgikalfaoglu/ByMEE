/**
 * Cloudflare Worker entry (BM-089). `wrangler deploy` uploads this file.
 * Secrets: ANTHROPIC_API_KEY, SESSION_SECRET, ACCESS_CODE (see README.md).
 */

import { anthropicModel } from './anthropic';
import { handle, type Env } from './handler';

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env, {
      callModel: anthropicModel(env.ANTHROPIC_API_KEY),
      now: () => new Date(),
      // Only method, path, status, time, model and token counts; never bodies or tokens.
      log: (line) => console.log(JSON.stringify(line)),
    });
  },
};
