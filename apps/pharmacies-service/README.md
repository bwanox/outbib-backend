# pharmacies-service (Outbib)

Pharmacy discovery + caching service for **Outbib**.

This service syncs pharmacies from **Google Maps / Places API** for a given city, stores them in **PostgreSQL** as the source of truth, and uses **Redis** for fast reads. The API serves local data after sync to reduce external API calls.

- **Service API base**: `http://localhost:3004` (docker-compose)
- **Gateway API base**: `http://localhost:8080/pharmacies`
- **Health**: `GET /health` → `{"status":"ok"}`
- **Swagger**: `GET /docs`

---

## Technology

- **Runtime**: Node.js 20
- **Framework**: NestJS
- **Language**: TypeScript
- **Database**: PostgreSQL
- **ORM**: Prisma (`prisma`, `@prisma/client`)
- **Cache**: Redis (list + detail caching)
- **API docs**: Swagger UI at `/docs`
- **Validation**: `class-validator` + `class-transformer` via Nest global `ValidationPipe`

---

## Data model (Prisma)

Core entities:

- **Pharmacy**
  - `placeId` (unique), `name`, `address`, `city`, `country`, `lat`, `lng`
  - `phone`, `website`, `rating`, `ratingsCount`
  - `openingHoursJson`, `isOpenNow`, `types`, `source`, `lastSyncedAt`
- **PharmacyReview** (optional)
  - `authorName`, `rating`, `text`, `relativeTimeDescription`, `time`
- **SyncJob**
  - `city`, `status`, `startedAt`, `finishedAt`, `fetchedCount`, `upsertedCount`, `errorsJson`

See `prisma/schema.prisma` for full schema.

---

## Environment variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DATABASE_URL` | yes | - | Postgres connection string |
| `REDIS_URL` | no | `redis://redis:6379` | Redis connection string |
| `GOOGLE_MAPS_API_KEY` | yes (for sync) | - | Google Places API key |
| `MAPS_DEFAULT_COUNTRY` | no | - | Optional default country for sync |
| `SYNC_CONCURRENCY` | no | `3` | Max parallel detail requests |

### Local `.env` (dev)

This repo includes `apps/pharmacies-service/.env` for local dev with Docker:

```
DATABASE_URL=postgresql://outbib:outbib@localhost:5432/outbib_pharmacies
REDIS_URL=redis://localhost:6379
GOOGLE_MAPS_API_KEY=
MAPS_DEFAULT_COUNTRY=
SYNC_CONCURRENCY=3
```

---

## API endpoints

### Public read endpoints

- `GET /pharmacies`
  - Query: `city` (required), optional `q`, `page`, `limit`, `minRating`
- `GET /pharmacies/nearby`
  - Query: `lat`, `lng`, optional `radiusMeters` (default 3000), `limit`
- `GET /pharmacies/:id`
- `GET /pharmacies/by-place/:placeId`

### Sync/admin endpoints

- `POST /pharmacies/sync`
  - Body: `{ "city": string, "country"?: string, "force"?: boolean }`
  - Triggers Google Places sync + upserts
- `GET /pharmacies/sync/status?city=...`

---

## Caching

- `GET /pharmacies`: cached by `city + page + limit + q + minRating` for 1 hour
- `GET /pharmacies/nearby`: cached by exact coords + radius + limit for 1 hour
- `GET /pharmacies/:id` and `GET /pharmacies/by-place/:placeId`: cached for 24 hours

Cache entries are invalidated on sync (best-effort, by prefix).

---

## Synthetic local-only run (existing local stack)

The main local-stack supervisor now starts this service and configures the gateway; use `LOCAL_STACK.md` at the repository root instead of starting another copy. The following standalone instructions are retained for isolated development only. It uses only synthetic data and must never be used for care. It assumes the local stack's dedicated PostgreSQL and Redis are running on `127.0.0.1:18080` and `:18082`. The database is persistent. Check that `outbib_pharmacies` does not already exist before creating it; do not reuse an unrelated database. The local stack's trust authentication and loopback-only access are development-only.

```sh
cd /Users/bilalsahili/open-source-prep/outbib-backend/apps/pharmacies-service
export DATABASE_URL='postgresql://outbib_local@127.0.0.1:18080/outbib_pharmacies?schema=public'
export REDIS_URL='redis://127.0.0.1:18082'
export PHARMACIES_AUTO_SYNC_ON_MISS=false PHARMACIES_EXTERNAL_APIS_DISABLED=true GOOGLE_MAPS_API_KEY=''
"$HOME/.local/share/outbib-local-deps/pg/bin/createdb" -h 127.0.0.1 -p 18080 -U outbib_local outbib_pharmacies
../../node_modules/.bin/prisma generate --schema prisma/schema.prisma
../../node_modules/.bin/prisma migrate deploy --schema prisma/schema.prisma
"$HOME/.local/share/outbib-local-deps/pg/bin/psql" -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 18080 -U outbib_local -d outbib_pharmacies -f prisma/seed-fictional.sql
../auth-service/node_modules/.bin/nest build
NODE_PATH="$HOME/.local/share/outbib-local-deps/node_modules" NODE_OPTIONS='--require=/Users/bilalsahili/open-source-prep/outbib-backend/scripts/local-loopback.cjs' PORT=18109 node dist/main.js
# In another terminal:
python3 test/local-smoke.py
```

On this machine the workspace dependency tree was incomplete: `@nestjs/config@4.0.4` and `dotenv-expand@12.0.3` were extracted from the local npm cache into this service's ignored `node_modules`, and its `ioredis` links to the existing local-deps copy. `nest` and Jest above come from the existing auth workspace; Prisma is at the repo root. A clean checkout needs an installed service dependency tree; `npm ci --offline --workspaces=false` failed here due to missing cache entries. This setup has not been verified on a clean machine. For unit tests on this machine use `NODE_PATH="$(pwd)/../auth-service/node_modules:$HOME/.local/share/outbib-local-deps/node_modules" ../auth-service/node_modules/.bin/jest --runInBand --watchman=false`.

The seed is insert-only and contains two imaginary Fictionville pharmacies at synthetic coordinates 0,0. The main launcher connects the gateway to this service; the web UI requires manually searching Fictionville. Seeding after an earlier query can leave old Redis entries until TTL expiry; the demo seed does not flush shared Redis. The local disabling flag blocks Google provider calls, but is not an OS-level outbound firewall. Sync is not authenticated in this service; never expose it publicly.

## Running locally

This service expects Postgres + Redis. Use the shared `docker-compose.yml` at the repo root, or run services manually.

### Docker Compose

The root `docker-compose.yml` includes:
- `pharmacies-migrate` (runs `prisma migrate deploy`)
- `pharmacies-service` (port `3004:3000`)
- Postgres + Redis

### Prisma

```bash
# From repo root
DATABASE_URL=postgresql://outbib:outbib@localhost:5432/outbib_pharmacies \
  npx prisma migrate dev --schema apps/pharmacies-service/prisma/schema.prisma --name init

DATABASE_URL=postgresql://outbib:outbib@localhost:5432/outbib_pharmacies \
  npx prisma generate --schema apps/pharmacies-service/prisma/schema.prisma
```

### Start service

```bash
# From repo root
npm -w pharmacies-service run start:dev
```

### Tests (watchman note)

If you hit a Watchman permission error, run:

```bash
npm -w pharmacies-service test -- --watchman=false
```

---

## Example sync

```bash
curl -X POST http://localhost:3000/pharmacies/sync \
  -H "Content-Type: application/json" \
  -d '{"city":"Casablanca","country":"Morocco"}'
```

### Via API Gateway

```bash
curl -X POST http://localhost:8080/pharmacies/sync \
  -H "Content-Type: application/json" \
  -d '{"city":"Casablanca","country":"Morocco"}'
```

---

## Notes

- **Postgres** is the source of truth. Redis is a performance layer.
- Google Places API is only used for initial sync or periodic refresh.
- The Maps client is rate-limit friendly with basic concurrency control and pagination handling.
- API Gateway proxies `/pharmacies/*` to the service. Set `PHARMACIES_URL` in the gateway environment (already wired in docker-compose).
