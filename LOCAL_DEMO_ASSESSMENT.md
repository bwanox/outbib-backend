# Outbib backend: local demonstration assessment

Assessment of the existing Outbib Backend Team project at `c04cef7`; team authorship and attribution remain unchanged. This is not a production readiness or clinical-safety assessment. Use synthetic data only. Do not publish this service or enter real patient information.

## What was actually run

On macOS with Node v26.5.0, npm 11.17.0 and Python 3.12.8 (the service Dockerfiles use Node 20):

```sh
cd /Users/bilalsahili/open-source-prep/outbib-backend
npm ci --ignore-scripts --workspace api-gateway --include-workspace-root --no-audit --no-fund
npm run build --workspace api-gateway
python3 apps/api-gateway/test/proxy-smoke.py
npm test --workspace api-gateway -- --runInBand
npm run test:e2e --workspace api-gateway -- --runInBand
```

`npm ci` downloaded packages locally; lifecycle scripts were deliberately disabled. It emitted an `inflight` deprecation warning. Do not run `npm run lint` as a read-only check: the workspace lint scripts use `eslint --fix`. No global packages or sudo were used. The Python smoke test starts the real built gateway on an ephemeral local port, with an in-process loopback HTTP server as a synthetic upstream. It checks JSON POST forwarding to `/api/auth/login` and `/api/ai/query`; these are **proxy tests**, not working auth or AI service tests. Both pass after the gateway fix. The existing gateway unit and e2e suites pass one test each, but test only the scaffolded root controller.

The `/api/ai` alias originally returned 404; the regression test was observed failing before the fix. `/ai` and `/api/ai` now share the same handler. The test uses no secrets, real accounts, data, external AI API or database.

## Integration and routes (source inspection, unless stated otherwise)

Gateway listens on `PORT` (default 3000); compose publishes `8080:3000`. `/health` and `/api/health` are gateway-only liveness responses, not checks of dependencies. The gateway uses HTTP proxies and generally accepts both the listed paths and `/api`-prefixed equivalents. Examples:

| Public route | Downstream route | Source behavior / requirements |
| --- | --- | --- |
| POST `/api/auth/register`, `/login`, `/refresh`, `/logout` | `/auth/...` | Register returns id/email/role/status, not tokens; login returns accessToken and refreshToken. Passwords and refresh token hashes use bcrypt; Prisma/Postgres required. |
| GET `/api/auth/me` | `/auth/me` | Bearer JWT required. Admin role/disable PATCH routes also exist. |
| GET/PATCH `/api/users/me` | `/users/me` | Bearer JWT required. Profiles stored separately; NATS registration events create/mirror profiles. |
| GET `/api/doctors`, `/:id`; POST `/api/doctors`, `/import`; PATCH `/:id`, `/:id/claim` | `/doctors/...` | DB-backed discovery and writes; Maps import calls an external provider. Controller exposes writes/claim without guards. |
| GET `/api/pharmacies`, `/nearby`, `/by-place/:placeId`, `/:id`, `/sync/status`; POST `/sync` | `/pharmacies/...` | DB-backed; sync uses Google Places (external usage/cost), and controller has no auth guard. |
| GET/POST `/api/reminders`, PATCH/DELETE `/:id`, POST `/:id/snooze`, `/rebuild-cache` | `/reminders/...` | Bearer JWT, Postgres and Redis. |
| GET `/api/reminders/calendar`, `/calendar/day`; POST `/calendar/events/:eventId/{complete,skip,snooze}` | `/calendar/...` | Bearer JWT. |
| GET `/api/reminders/trackers/water`; POST `/api/reminders/trackers/water/log` | `/trackers/...` | Bearer JWT. |
| POST `/ai/chat` or `/api/ai/chat`, `/query`; GET `/ai/memory`, `/chats`, `/chats/:id` (and `/api/ai/...`) | `/ai/...` | JWT optional for chat/query and memory; chat history requires identity. Model requests use OpenRouter externally when configured; no models returns an unavailable message. AI database connects on startup. `/ai/health` is AI health. |
| POST `/api/emergencies/Emergency` | `/Emergency` | Prototype only: hard-coded user ID, swallowed errors, success response regardless; not suitable for a real emergency. Compose does not start this service. |

Gateway downstream environment defaults are `AUTH_URL`, `USERS_URL`, `DOCTORS_URL`, `PHARMACIES_URL`, `REMINDERS_URL`, `EMERGENCIES_URL`, `AI_URL` at corresponding Docker DNS hosts and port 3000. `AI_PROXY_TIMEOUT_MS` defaults to 8000, `AI_PROXY_RETRIES` to 1. Gateway CORS currently reflects all origins with credentials. Data contracts are under `packages/contracts`; JSON auth register/login accept email and password; refresh/logout accept refreshToken. Services default `JWT_SECRET` to a known development value. Production secrets and public exposure are inappropriate.

## Additional reproducible contract checks

These commands install dependencies locally and may download public npm packages; they do not contact a database, Maps, NATS, or a paid provider. `npm ci` replaces this checkout's `node_modules`; use a disposable checkout if that matters. The rebuild may run bcrypt's install script; use a trusted package/lockfile and review it first.

```sh
npm ci --ignore-scripts --workspace auth-service --workspace api-gateway --include-workspace-root --no-audit --no-fund
npm rebuild bcrypt --workspace auth-service
npm run build --workspace api-gateway
python3 scripts/test_compose_security.py
python3 apps/api-gateway/test/proxy-smoke.py
npm run test:e2e --workspace auth-service -- --runInBand test/auth-contract.e2e-spec.ts
```

The auth contract test exercises the actual Nest HTTP controller, validation, guard, JWT and bcrypt using synthetic inputs, but **substitutes an in-memory Prisma delegate and no-op event publisher**. It covers register, duplicate registration, invalid password, missing bearer, login, `me`, refresh, and logout. It does not prove real PostgreSQL, NATS or gateway-to-auth integration. The gateway smoke uses a synthetic HTTP upstream, not auth. These should not be presented as a real backend end-to-end proof.

Native PostgreSQL server tools (`postgres`, `initdb`, `pg_ctl`) were not found on PATH or in the checked Homebrew/Postgres.app locations; Docker was not used. `npm run prisma:generate --workspace auth-service` succeeds, but `npm run build --workspace auth-service` fails with four TypeScript errors: generated client is under the auth workspace while the hoisted `@prisma/client` resolves its missing root `.prisma/client`. A real isolated proof still requires an explicitly disposable loopback-only Postgres cluster, a corrected isolated Prisma client resolution, migration deployment, and gateway plus real auth requests. Do not point tests at an existing database. No migrations or database writes were attempted.

## Full-stack startup blockers and risks

* Docker daemon was reported nonresponsive; no containers, migrations, databases, external services, full-stack requests, or frontend integration were run. The existing README's one-command Kubernetes claim is **not verified**; its global-install, host-file, deployment, and teardown instructions were not followed.
* Compose includes fixed-name containers, a persistent Postgres volume, public host ports, development credentials and preconfigured URLs, plus required untracked `.env` files for doctors, pharmacies and AI. Review and isolate configuration before running; do not run it against an existing real volume or system. The Maps key now comes from `GOOGLE_MAPS_API_KEY` (empty by default). Its previous embedded default had the form of a Google API key and no recognizable placeholder marker; its validity and ownership are unknown. Treat it as potentially real and exposed; the owner should investigate and decide on revocation/rotation. It remains in public Git history: local reachable-history scan found it in 21 of 34 commits, in one distinct path (`docker-compose.yml`). No provider validation, key reuse, revocation, rotation, or history rewrite was performed.
* Compose points auth at the users database, disables NATS for both auth and users, and has no auth/users migration jobs; auth registration events cannot create profiles through NATS in that configuration. Do not assume a registration produces a profile. Redis backs reminders; PostgreSQL schemas/clients and migrations differ per service. Prisma generation output/workspace resolution is explicitly identified as a risk in the source.
* Compose AI publishes `3009:3009`, but its application defaults to port 3000 unless its env file overrides `PORT`; gateway defaults to `ai-service:3000`. These settings must agree. Compose does not define emergencies-service. AI can transmit user content to a third-party provider; email and certain phone patterns are redacted, not comprehensive de-identification. Avoid all real clinical inputs.
* Auth JWT defaults, all-origin CORS, unguarded doctor/pharmacy mutation/import endpoints, externally funded Maps/OpenRouter calls, emergency error handling and no documented synthetic seeding are blockers to safe public/demo deployment. The browser frontend, auth login, doctors, pharmacies, reminders and AI have not been end-to-end verified. Running a gateway health check alone does not demonstrate these workflows.
* Existing README says all services expose root `/health`; AI defines `/ai/health`, while emergency's root health method is commented out. Its examples also disagree about ingress ports and JavaScript cannot generally set the `Host` header.

No real user accounts, credentials, clinical data, remote writes, publications, purchases, deployment, commits or pushes were used.
