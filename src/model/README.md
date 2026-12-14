# Model gateway (BM-087, Berfin)

One place calls the language model. Everything else asks through `modelGateway()` from `@/model`.

| Rule (User Stories v6.3, 5A) | Where |
|---|---|
| Haiku 5.5 by default, Sonnet 5.5 only for a plan change after a trigger, a conflict in the request, or when Haiku's output failed the check twice | `models.ts` `pickModel`, `gateway.ts` `askJson` |
| One fixed model for a whole evaluation run set | `createModelGateway({ fixedModel })` |
| Model id and version in every run record, with token counts and cost | `gateway.runRecord(runId)` |
| Time-out and one retry (time-out, 429, 5xx, lost connection; never on 4xx) | `gateway.ts` `send` |
| Cost counter per run and a monthly limit | `costOf`, `monthlySpend`, `ModelBudgetError` |
| The API key is never in the app | the app only talks to our server (`serverTransport`); a test scans `src/`, `app/` and `app.json` |
| A fake model for unit tests | `fakeModel` |
| Nice to have: prompt caching for the fixed system prompt, cost report per run set | `cacheSystem` (default on), `costReport` |

## What the server does (BM-089)

The server keeps the key in its secrets and calls the Claude API with the official Anthropic SDK (`@anthropic-ai/sdk`).

`POST /model` with `Authorization: Bearer <session token>`

```json
{ "model": "claude-haiku-5-5", "system": "...", "messages": [{ "role": "user", "content": "..." }], "maxTokens": 2048, "cacheSystem": true }
```

Answer:

```json
{ "text": "...", "model": "<model id as the API reports it>", "stopReason": "end_turn", "usage": { "inputTokens": 0, "outputTokens": 0, "cacheReadTokens": 0 } }
```

The server sends `system` as one text block with `cache_control: { type: "ephemeral" }` when `cacheSystem` is true, checks `stop_reason` before reading the text, and maps `usage.input_tokens`, `usage.output_tokens` and `usage.cache_read_input_tokens`. A refusal or an API error comes back as a non-200 status; 429 and 5xx are retried once by the gateway.
