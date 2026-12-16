# Beemy server (BM-089, Berfin)

A small Cloudflare Worker so that the Claude API key (and, with BM-091, the Google tokens) are never on the phone.
The app's model gateway (`src/model`, BM-087) talks only to this server.

| Endpoint | Who may call | What |
|---|---|---|
| `GET /health` | anyone | `{ ok: true }` |
| `POST /session` | anyone **with the access code** | `{ accessCode }` → `{ token, expiresAt }` (30 days) |
| `POST /model` | session token only | the gateway request (`src/model/README.md`) → the model answer |
| `/google/*`, `/search` | session token only | `501` until BM-091 / BM-094 |

- Every endpoint except `/health` answers `401` without a valid session token (`Authorization: Bearer <token>`). Tokens are signed with `SESSION_SECRET`; nothing is stored.
- Only `claude-haiku-5-5` and `claude-sonnet-5-5`, at most 4096 output tokens. The fixed system prompt is sent with prompt caching.
- Model errors: rate limit → `429`, model service down → `502` (the app retries both once), refusal → `422`, bad request → `400`, our key wrong or out of credit → `500`.
- Logs: method, path, status, time, model and token counts. Never bodies, tokens or keys.

## Secrets (never in the repo)

| Secret | Who sets it |
|---|---|
| `ANTHROPIC_API_KEY` | Ezgi (`beemy-demo` workspace key, $10/month limit) |
| `SESSION_SECRET` | any long random text |
| `ACCESS_CODE` | the code the team types once in the app |

```bash
cd server
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put SESSION_SECRET
npx wrangler secret put ACCESS_CODE
```

## Run locally

```bash
cd server
npm install
cp .dev.vars.example .dev.vars   # put the dev key (beemy-dev) here; .dev.vars is git-ignored
npx wrangler dev                 # http://localhost:8787
```

## Deploy

```bash
cd server
CLOUDFLARE_API_TOKEN=<the Workers-only token from Ezgi> npx wrangler deploy
```

## Tests

`server/src/handler.test.ts` and `src/model/live.test.ts` run with the app's `npm test`. They use the BM-087 fake model; nothing calls the real Claude API.
