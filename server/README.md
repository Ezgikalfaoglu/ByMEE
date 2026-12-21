# Beemy server (BM-089, Berfin)

A small Cloudflare Worker so that the Claude API key (and, with BM-091, the Google tokens) are never on the phone.
The app's model gateway (`src/model`, BM-087) talks only to this server.

| Endpoint | Who may call | What |
|---|---|---|
| `GET /health` | anyone | `{ ok: true }` |
| `POST /session` | anyone **with the access code** | `{ accessCode }` → `{ token, expiresAt }` (30 days) |
| `POST /model` | session token only | the gateway request (`src/model/README.md`) → the model answer |
| `POST /google/connect` | session token only | `{ authUrl }`: the Google sign-in link (BM-091), valid 10 minutes |
| `GET /auth/google/callback` | Google, with the one-time `state` from `/google/connect` | stores the tokens, shows "connected" |
| `GET /google/status` | session token only | `{ connected, email, allowList }` |
| `DELETE /google` | session token only | removes the tokens here and at Google (Settings) |
| `GET /google/inbox?max=10` | session token only | `{ mails: [{ id, threadId, from, name, subject, receivedAt, snippet, body }] }` |
| `POST /google/send` | session token only | `{ actionId, to, subject, body, inReplyTo? }` → sent; only to `ALLOWED_RECIPIENTS` (else `403`) |
| `POST /google/calendar` | session token only | `{ actionId, title, start, end }` → the event |
| `/search` | session token only | `501` until BM-094 |

- Every endpoint except `/health` answers `401` without a valid session token (`Authorization: Bearer <token>`). Tokens are signed with `SESSION_SECRET`; nothing is stored.
- Only `claude-haiku-5-5` and `claude-sonnet-5-5`, at most 4096 output tokens. The fixed system prompt is sent with prompt caching.
- Model errors: rate limit → `429`, model service down → `502` (the app retries both once), refusal → `422`, bad request → `400`, our key wrong or out of credit → `500`.
- Logs: method, path, status, time, model and token counts. Never bodies, tokens or keys.

### Google (BM-091)

- Scopes: `gmail.readonly`, `gmail.send`, `calendar.events` (the smallest that cover read, send and calendar add; reply drafts are written in the app). The Google app stays in **Testing** mode; only the team's test accounts can sign in.
- The refresh token is kept in KV (`GOOGLE_TOKENS`) under the app session; the app never gets a Google token. Access tokens are cached in KV until they expire.
- `send` and `calendar` take the executor's `actionId`: the app calls them only for an action the executor ran (approved on 36, or allowed by the task's authority). The same `actionId` never sends twice.
- E-mail goes only to the addresses in `ALLOWED_RECIPIENTS`; the app's executor blocks the others first, the server checks again.
- If the user removes Beemy in their Google account, the next call answers `401 revoked` and the dead token is dropped; connect again.

## Secrets (never in the repo)

| Secret | Who sets it |
|---|---|
| `ANTHROPIC_API_KEY` | Ezgi (`beemy-demo` workspace key, $10/month limit) |
| `SESSION_SECRET` | any long random text |
| `ACCESS_CODE` | the code the team types once in the app |
| `GOOGLE_CLIENT_SECRET` | Ezgi (Google Cloud project beemy-demo) |
| `ALLOWED_RECIPIENTS` | Ezgi: comma-separated addresses Beemy may e-mail in the demo |

`GOOGLE_CLIENT_ID` (not a secret) and the KV namespace `GOOGLE_TOKENS` are in `wrangler.toml`.

```bash
cd server
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put SESSION_SECRET
npx wrangler secret put ACCESS_CODE
```

## Security (17 Dec 2026)

- **Access code:** after 5 wrong codes from one address, `/session` answers 429 for 15 minutes (counter in the `GOOGLE_TOKENS` KV). The app shows "Too many wrong tries".
- **Sessions:** a session token is valid 30 days. To end every session at once (a phone is lost, the code leaked), set a new `SESSION_SECRET` and a new `ACCESS_CODE`.
- **Cost:** one `/model` call has at most 20 messages, 40,000 characters and 4,096 output tokens; only Haiku 5.5 and Sonnet 5.5. The `beemy-demo` workspace keeps its $10/month limit.
- **Web demo (CORS):** only the origins in `ALLOWED_ORIGINS` (`wrangler.toml`) get CORS headers; the phone app sends no origin and is not affected. `npx expo start --web` runs on `http://localhost:8081`, which is in the list. A hosted web build needs its address added there, and the server deployed again. The team's Codespace web demo is listed (17 Dec). Until the server is deployed again, a browser on that address cannot reach `/session`: the preflight gets `401`, and the app reads that as a code that was not accepted.
- **Keys:** only in Worker secrets. Nothing secret is in `wrangler.toml`, the app or the repo history (checked 17 Dec).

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

`server/src/handler.test.ts`, `server/src/google.test.ts`, `src/model/live.test.ts` and `src/live/google.test.ts` run with the app's `npm test`. They use the BM-087 fake model and a fake Google; nothing calls the real Claude API or Google.

## Signing in with Google or Apple (22 Dec)

The app's "Continue with Google" and "Apple" buttons sign in through this server (`src/signin.ts`).
The session is the same as the access code's, so live mode, Gmail and the calendar work right after.

**Google** uses the same OAuth client and the same callback address as the Gmail connect
(`/auth/google/callback`), so nothing new is needed in the Google Cloud console. While the app is in
Testing mode, only the people listed under *OAuth consent screen → Test users* can sign in: add the
team's and the advisor's Google addresses there. To let only some of them in, set
`npx wrangler secret put ALLOWED_SIGNIN` (comma-separated addresses).

**Apple** needs a paid Apple Developer account. In *Certificates, Identifiers & Profiles*:
1. An App ID with *Sign in with Apple* turned on.
2. A *Services ID* (for example `com.beemy.web`) with *Sign in with Apple* configured: domain
   `beemy-server.selinezgikal.workers.dev`, return URL
   `https://beemy-server.selinezgikal.workers.dev/auth/apple/callback`.
3. A *Key* with *Sign in with Apple*: download the `.p8` file (once) and note its Key ID.

Then, in `server`:

```
npx wrangler secret put APPLE_SERVICES_ID   # the Services ID
npx wrangler secret put APPLE_TEAM_ID       # 10 characters, top right in the Apple Developer site
npx wrangler secret put APPLE_KEY_ID        # 10 characters, from the key
npx wrangler secret put APPLE_PRIVATE_KEY   # paste the whole .p8 file
```

Until all four are set, the Apple button says that Apple sign-in is not set up on the server.
The web demo's address must be in `ALLOWED_ORIGINS`: the browser can only be sent back there or to the app.
