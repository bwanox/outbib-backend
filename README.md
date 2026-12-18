# Outbib Backend — PocketDoc

An experimental NestJS/TypeScript backend for Outbib, created by Bilal Sahili ([bwanox](https://github.com/bwanox)). It explores a gateway and separate services for authentication, user profiles, discovery, reminders, emergencies and AI-assisted interactions.

> **Current local setup:** For the synthetic loopback web stack, start with [LOCAL_STACK.md](LOCAL_STACK.md). Its launcher builds the adjacent frontend and starts the listed backend services, but **does not start AI**. The longer assessment and manual setup below are retained for historical context; parts predate subsequent local changes, contain machine-specific paths, and are not a verified clean-checkout quick start. Do not run the destructive volume or cluster teardown commands below unless you have reviewed their scope and explicitly intend to delete those resources.

The launcher uses locally installed dependencies and binaries, migrates and seeds dedicated databases, and preserves local state on shutdown. Its documentation explains overrides and limitations. The frontend is in the sibling `outbib-frontend` repository. For an isolated backend-free preview, see that repository's `DEMO_LOCAL.md`.

The synthetic emergency service only records a test event and reports that no notification was sent; it does not dispatch help. The AI service can be run separately as described in [its local guide](apps/ai-service/LOCAL_OFFLINE.md). A Qwen2.5-1.5B Q4 model has been used in the local prototype context, but it is not bundled or started by the launcher; model availability, configuration and inference should be checked separately. A model's weights, quantization, runtime and any remote provider have their own licenses and terms, which are not granted by this repository's license. Check the exact model source and terms before downloading, using or redistributing it; do not assume a generic Q4 filename identifies those terms.

Local web AI history clearing applies to the current account on that device; older unscoped device history and server-side data may remain. Provider filters such as 24/7 are disabled when data is unavailable, rather than proving real availability. These limits and the broader security issues below preclude real patient use.

The repository's original work is [all rights reserved](LICENSE), copyright Bilal Sahili. Earlier releases granted under MIT retain those permissions; third-party dependencies, models and data retain their own terms.

> **Prototype only:** This project is not production-ready, clinically validated, or suitable for emergency response. Do not expose it publicly or use real patient information, credentials or other sensitive data. Use isolated local infrastructure and synthetic data only. AI output is not medical advice.

---

## What exists and what has been verified

- This npm-workspaces monorepo contains the services listed below, shared contracts, Dockerfiles, a Compose configuration, Kubernetes manifests and deployment scripts. **These artifacts are not proof of a working deployment.**
- **Verified (local, no Docker):** An isolated local exercise used the real gateway, auth and users services with disposable PostgreSQL databases and NATS JetStream. Registration, login, authenticated profile retrieval and a persisted profile update worked for a synthetic user. A separate gateway smoke test used a synthetic upstream; it did not test real downstream services.
- **Verified (local, no Docker):** Standalone auth, users and reminders integration has been exercised locally with synthetic data.
- **NOT verified:** Full Docker Compose and kind/Kubernetes startup, frontend integration, deployment, and clinical or production safety. **During the local assessment the Docker daemon was unresponsive.** A gateway health response alone does not establish downstream health.
- Some checks and fixes exist only as **uncommitted local changes** and are not necessarily present in the public repository.

---

## Architecture

The intended shape is HTTP clients → API gateway → domain services, with PostgreSQL/Prisma for persistence, Redis for selected features, and NATS/JetStream for events. Kubernetes manifests describe a kind cluster and ingress-nginx. These components and configurations exist in the repository, but their complete interaction and operational properties remain unverified.

| Component | Intended responsibility |
| --- | --- |
| `api-gateway` | HTTP routing to services |
| `auth-service` | Registration, login, JWTs and account administration |
| `users-service` | User profiles and preferences |
| `doctors-service` | Doctor discovery and management |
| `pharmacies-service` | Pharmacy discovery and synchronization |
| `reminders-service` | Reminders, calendar and trackers |
| `emergencies-service` | Experimental emergency functionality |
| `ai-service` | Experimental AI interactions and chat history |

Auth publishes user events consumed by users-service. In the isolated exercise NATS and the users consumer were started before registration. **Publication is not transactional or acknowledged by JetStream**, so a successful registration does **not** guarantee that a user profile is created, particularly during startup or failure. A profile fallback can conceal a missing projection.

### Repository layout

```text
apps/               NestJS services and service-specific Dockerfiles
packages/contracts/ Shared DTOs and event contracts
docker/             PostgreSQL initialization scripts
docker-compose.yml  Experimental Compose configuration
k8s/                kind configuration and Kubernetes manifests
scripts/            Local cluster and health-check scripts
.github/workflows/  Image build and deployment workflow
```

The stack includes Node.js, NestJS, TypeScript, PostgreSQL, Prisma, Redis, NATS, Docker and Kubernetes. Provider integrations include Google Places and OpenRouter; invoking them can transmit data externally and incur charges.

---

## Security and safety limitations

- Doctor mutation/import/claim endpoints and pharmacy synchronization endpoints lack authentication guards in the inspected controllers. Do not assume the gateway secures them. AI chat/query and memory allow optional authentication; chat history requires identity. Auth requirements vary by endpoint.
- The gateway reflects browser origins with credentials enabled, and several services have development JWT defaults. Compose publishes ports and includes development database credentials. These settings are not appropriate for an internet-facing or sensitive-data deployment.
- The emergency prototype has hard-coded identity and error handling that can report success despite a failure. **Never rely on it for an actual emergency.**
- AI and Maps requests may reach external providers. Redaction is incomplete and is not a privacy guarantee; do not submit real health information.
- A Maps API-key-like value was previously present in public repository history. Its validity and ownership have not been established. The owner should investigate and rotate or revoke it if applicable; removing it from the current file does not remove it from history. Never paste credentials into issues, documentation or commits.

---

## Local development prerequisites

The setup below describes the existing configuration; **it is not a verified quick start**. Work in a disposable checkout and isolated environment. Review scripts, manifests and configuration before running them: they can create or delete resources, download images or packages, expose ports, and write persistent data.

- Node.js and npm for workspace development. Service Dockerfiles use Node 20; the isolated assessment used Node 26 and npm 11. The root `package.json` specifies npm 11.4.1. Compatibility across versions has not been established.
- For Compose: Docker with a responsive daemon and the Compose plugin; available host ports and disk space; the configuration files referenced by `env_file` under `apps/doctors-service/`, `apps/pharmacies-service/`, and `apps/ai-service/`. These `.env` files are **not supplied by the repository**; inspect each service's configuration before creating local files. Never commit secrets.
- For kind: a responsive Docker daemon, `kind`, `kubectl`, network access to images and the ingress-nginx manifest, and available host ports 18081 and 18443. The script uses a cluster named `outbib` and namespace `outbib`.
- Service-specific PostgreSQL databases, Prisma clients and migrations; Redis and NATS where required. **A database health check does not apply application migrations.** Optional external integrations need appropriate provider configuration; leave them disabled unless intentionally testing them with synthetic data.

Install dependencies and generate Prisma clients only after reviewing the relevant workspace instructions and configuration. Some npm scripts modify files; for example, workspace lint scripts use `eslint --fix`. See each service's README and `package.json` for its commands.

---

## Known startup gaps (Compose vs. K8s vs. Verified Local)

| Area | Compose (`docker-compose.yml`) | K8s (`k8s/base/`) | Verified Local (No Docker) |
|------|-------------------------------|-------------------|----------------------------|
| **NATS / Events** | `NATS_DISABLED: "true"` for auth, users, reminders, doctors. No NATS service defined. | Full NATS + JetStream deployment (`nats.yaml`). InitContainers publish events. | ✅ **Verified**: Isolated NATS JetStream on loopback; auth→users event flow tested with synthetic data. |
| **Auth DB / Migrations** | Points to `outbib_users` DB (same as users). **No migration job.** | Dedicated `outbib_auth` DB. InitContainer runs `prisma:migrate:deploy`. | ✅ **Verified**: Disposable `outbib_auth` DB; migrations applied via `prisma migrate deploy`. |
| **Users DB / Migrations** | Points to `outbib_users` DB. **No migration job.** | Dedicated `outbib_users` DB. InitContainer runs `prisma:migrate:deploy`. | ✅ **Verified**: Disposable `outbib_users` DB; migrations applied. |
| **Reminders DB / Migrations** | `reminders-migrate` job runs `prisma migrate deploy` before service. | InitContainer runs `prisma:migrate:deploy`. | ✅ **Verified**: Disposable `outbib_reminders` DB; migrations applied. |
| **Pharmacies DB / Migrations** | `pharmacies-migrate` job runs `prisma migrate deploy` before service. | InitContainer runs `prisma:migrate:deploy`. | ⚠️ Not exercised locally. |
| **Doctors DB / Migrations** | Runtime `prisma generate` in container command. **No migration job.** | InitContainer runs `prisma generate` + `prisma migrate deploy`. | ⚠️ Not exercised locally. |
| **AI DB / Migrations** | Runtime `prisma generate` in container command. **No migration job.** | **No initContainers** for generate/migrate. | ⚠️ Not exercised locally. |
| **Emergencies Service** | **Missing entirely from Compose.** | Deployed (`emergencies-service.yaml`). | ❌ Not exercised. |
| **AI Service Port** | Publishes `3009:3000`. Container has no explicit `PORT=3000`. Gateway expects `ai-service:3000`. | ContainerPort 3000. Gateway expects `ai-service:3000`. | ⚠️ Port mismatch in Compose; not exercised locally. |
| **Required `.env` files** | `apps/doctors-service/.env`, `apps/pharmacies-service/.env`, `apps/ai-service/.env` required but **not supplied**. | ConfigMap/Secrets referenced; not supplied in repo. | ✅ Not needed for verified local exercise (inline env). |
| **Prisma Client Generation** | Auth/Users: build-time in Dockerfile (fails due to workspace resolution). Doctors/AI: runtime workaround. | InitContainers run `npm -w <svc> run prisma:generate`. | ✅ Verified: `prisma generate` runs in each workspace with corrected output path. |
| **Container Names / Volumes** | Fixed `container_name:` and persistent `postgres_data` volume → conflicts on re-run. | Standard K8s resources; no host conflicts. | ✅ No containers; disposable DB clusters in temp dirs. |

### Critical Compose configuration gaps

1. **NATS disabled for core services** — `NATS_DISABLED: "true"` on auth, users, reminders, doctors. Auth registration events cannot reach users-service. No NATS service is defined in Compose.
2. **Auth and Users share a database** — Both point to `outbib_users` but have incompatible schemas (User vs UserProfile). No migration jobs exist for either in Compose.
3. **AI service port mismatch** — Compose publishes `3009:3000` but the container does not set `PORT=3000` (defaults to 3000 only if the missing `.env` provides it). Gateway routes to `ai-service:3000` internally, but the published host port is 3009.
4. **Missing migration jobs** — Only reminders and pharmacies have migrate jobs. Auth, users, doctors, AI have none.
5. **Emergencies service absent** — Not in Compose at all.
6. **Required `.env` files not supplied** — doctors, pharmacies, ai services reference `env_file` that do not exist in the repo.
7. **Fixed container names + persistent volume** — Re-running Compose without cleanup fails due to name conflicts and stale data.
8. **Postgres init scripts only run on first volume creation** — Schema changes require manual volume removal.

---

## Verified local-only development setup (NO Docker required)

The following steps reproduce the **verified** local exercise using isolated PostgreSQL, NATS, and Redis processes. This works without Docker, kind, or any container runtime. All data is synthetic and disposable.

### Prerequisites (local tools only)

| Tool | Purpose | Install hint |
|------|---------|--------------|
| Node.js ≥ 20, npm ≥ 10 | Workspace install/build | `nvm`, `volta`, or system package manager |
| PostgreSQL ≥ 15 (`postgres`, `initdb`, `pg_ctl`, `psql`, `createdb`) | Disposable DB clusters | `brew install postgresql@15` (macOS), `apt install postgresql-15` (Debian/Ubuntu) |
| NATS Server (`nats-server`) with JetStream | Event streaming | `brew install nats-server` or download from <https://github.com/nats-io/nats-server/releases> |
| Redis Server (`redis-server`) | Caching for reminders | `brew install redis` or `apt install redis-server` |

> **Verify:** `which postgres nats-server redis-server` — all three must be on PATH.

### 1. Create isolated PostgreSQL clusters (one per service)

```bash
# Root directory for all temp DB clusters
export PG_ROOT="$(mktemp -d -t outbib-pg-XXXXXX)"
echo "Using $PG_ROOT"

# Helper: start a cluster on a free port, return port
start_pg() {
  local name=$1
  local dir="$PG_ROOT/$name"
  initdb -D "$dir" -A trust >/dev/null
  # Find free port
  local port=$(python3 -c 'import socket; s=socket.socket(); s.bind(("",0)); print(s.getsockname()[1]); s.close()')
  sed -i.bak "s/^#port = 5432/port = $port/" "$dir/postgresql.conf"
  pg_ctl -D "$dir" -l "$dir/log" -o "-p $port -c listen_addresses=''" start
  # Wait for ready
  for i in {1..30}; do pg_isready -p $port -q && break; sleep 0.2; done
  createdb -p $port outbib_$name
  echo $port
}

AUTH_PORT=$(start_pg auth)
USERS_PORT=$(start_pg users)
REMINDERS_PORT=$(start_pg reminders)
PHARMACIES_PORT=$(start_pg pharmacies)
DOCTORS_PORT=$(start_pg doctors)
AI_PORT=$(start_pg ai)

echo "Ports: auth=$AUTH_PORT users=$USERS_PORT reminders=$REMINDERS_PORT pharmacies=$PHARMACIES_PORT doctors=$DOCTORS_PORT ai=$AI_PORT"
```

### 2. Start isolated NATS with JetStream

```bash
export NATS_DIR="$(mktemp -d -t outbib-nats-XXXXXX)"
NATS_PORT=$(python3 -c 'import socket; s=socket.socket(); s.bind(("",0)); print(s.getsockname()[1]); s.close()')
nats-server -a 127.0.0.1 -p $NATS_PORT -js -sd "$NATS_DIR" >"$NATS_DIR/server.log" 2>&1 &
NATS_PID=$!
sleep 1
# Create the stream used by contracts
nats --server="nats://127.0.0.1:$NATS_PORT" stream add OUTBIB_EVENTS --subjects "outbib.>" --storage memory
echo "NATS on port $NATS_PORT (pid $NATS_PID)"
```

### 3. Start isolated Redis

```bash
export REDIS_DIR="$(mktemp -d -t outbib-redis-XXXXXX)"
REDIS_PORT=$(python3 -c 'import socket; s=socket.socket(); s.bind(("",0)); print(s.getsockname()[1]); s.close()')
redis-server --port $REDIS_PORT --dir "$REDIS_DIR" --daemonize yes
sleep 0.5
redis-cli -p $REDIS_PORT ping
echo "Redis on port $REDIS_PORT"
```

### 4. Install workspace dependencies (once)

```bash
cd /Users/bilalsahili/open-source-prep/outbib-backend
npm ci --ignore-scripts --include-workspace-root --no-audit --no-fund
# bcrypt native build (required by auth-service)
npm rebuild bcrypt --workspace auth-service
```

### 5. Generate Prisma clients for each service (corrected output path)

```bash
# Auth service
DATABASE_URL="postgresql://postgres@localhost:$AUTH_PORT/outbib_auth" \
  npx prisma generate --schema apps/auth-service/prisma/schema.prisma

# Users service
DATABASE_URL="postgresql://postgres@localhost:$USERS_PORT/outbib_users" \
  npx prisma generate --schema apps/users-service/prisma/schema.prisma

# Reminders service
DATABASE_URL="postgresql://postgres@localhost:$REMINDERS_PORT/outbib_reminders" \
  npx prisma generate --schema apps/reminders-service/prisma/schema.prisma

# Pharmacies service
DATABASE_URL="postgresql://postgres@localhost:$PHARMACIES_PORT/outbib_pharmacies" \
  npx prisma generate --schema apps/pharmacies-service/prisma/schema.prisma

# Doctors service
DATABASE_URL="postgresql://postgres@localhost:$DOCTORS_PORT/outbib_doctors" \
  npx prisma generate --schema apps/doctors-service/prisma/schema.prisma

# AI service (placeholder schema)
DATABASE_URL="postgresql://postgres@localhost:$AI_PORT/outbib_ai" \
  npx prisma generate --schema apps/ai-service/prisma/schema.prisma
```

> **Note:** The `output = "../node_modules/.prisma/client"` in each schema ensures the client is generated inside the workspace, avoiding the hoisted `@prisma/client` resolution failure seen in Docker builds.

### 6. Run migrations for each service

```bash
# Auth
DATABASE_URL="postgresql://postgres@localhost:$AUTH_PORT/outbib_auth" \
  npx prisma migrate deploy --schema apps/auth-service/prisma/schema.prisma

# Users
DATABASE_URL="postgresql://postgres@localhost:$USERS_PORT/outbib_users" \
  npx prisma migrate deploy --schema apps/users-service/prisma/schema.prisma

# Reminders
DATABASE_URL="postgresql://postgres@localhost:$REMINDERS_PORT/outbib_reminders" \
  npx prisma migrate deploy --schema apps/reminders-service/prisma/schema.prisma

# Pharmacies
DATABASE_URL="postgresql://postgres@localhost:$PHARMACIES_PORT/outbib_pharmacies" \
  npx prisma migrate deploy --schema apps/pharmacies-service/prisma/schema.prisma

# Doctors
DATABASE_URL="postgresql://postgres@localhost:$DOCTORS_PORT/outbib_doctors" \
  npx prisma migrate deploy --schema apps/doctors-service/prisma/schema.prisma
```

### 7. Build the verified services

```bash
npm run build --workspace auth-service
npm run build --workspace users-service
npm run build --workspace reminders-service
npm run build --workspace api-gateway
```

### 8. Start services in order (each in its own terminal)

**Terminal 1 — Auth Service**
```bash
export DATABASE_URL="postgresql://postgres@localhost:$AUTH_PORT/outbib_auth"
export NATS_URL="nats://127.0.0.1:$NATS_PORT"
export JWT_SECRET="dev-secret-change-in-production"
export PORT=3000
cd /Users/bilalsahili/open-source-prep/outbib-backend
node dist/apps/auth-service/main
```

**Terminal 2 — Users Service (must start AFTER NATS + Auth)**
```bash
export DATABASE_URL="postgresql://postgres@localhost:$USERS_PORT/outbib_users"
export NATS_URL="nats://127.0.0.1:$NATS_PORT"
export JWT_SECRET="dev-secret-change-in-production"
export PORT=3001
cd /Users/bilalsahili/open-source-prep/outbib-backend
node dist/apps/users-service/main
```

**Terminal 3 — Reminders Service**
```bash
export DATABASE_URL="postgresql://postgres@localhost:$REMINDERS_PORT/outbib_reminders"
export REDIS_URL="redis://127.0.0.1:$REDIS_PORT"
export JWT_SECRET="dev-secret-change-in-production"
export PORT=3002
export NATS_DISABLED="true"
cd /Users/bilalsahili/open-source-prep/outbib-backend
node dist/apps/reminders-service/main
```

**Terminal 4 — API Gateway (routes to above)**
```bash
export PORT=8080
export AUTH_URL="http://localhost:3000"
export USERS_URL="http://localhost:3001"
export REMINDERS_URL="http://localhost:3002"
export DOCTORS_URL="http://localhost:3003"
export PHARMACIES_URL="http://localhost:3004"
export AI_URL="http://localhost:3005"
export EMERGENCIES_URL="http://localhost:3006"
cd /Users/bilalsahili/open-source-prep/outbib-backend
node dist/apps/api-gateway/main
```

### 9. Verify the working flow (synthetic data only)

```bash
# Register a synthetic user
curl -s -X POST http://localhost:8080/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.test","password":"SyntheticPass123"}'

# Login
TOKEN=$(curl -s -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.test","password":"SyntheticPass123"}' | jq -r .accessToken)

# Get profile (created via NATS event from auth→users)
curl -s http://localhost:8080/api/users/me -H "Authorization: Bearer $TOKEN" | jq .

# Update profile
curl -s -X PATCH http://localhost:8080/api/users/me \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"firstName":"Synthetic","lastName":"User"}' | jq .
```

**Expected:** Register returns `{id, email, role, status}` (no tokens). Login returns `accessToken` + `refreshToken`. `GET /api/users/me` returns the profile mirrored from the auth registration event. `PATCH /api/users/me` persists changes.

### 10. Cleanup (run when done)

```bash
# Stop services (Ctrl+C in each terminal)
# Stop infra
pg_ctl -D "$PG_ROOT/auth" stop
pg_ctl -D "$PG_ROOT/users" stop
pg_ctl -D "$PG_ROOT/reminders" stop
pg_ctl -D "$PG_ROOT/pharmacies" stop
pg_ctl -D "$PG_ROOT/doctors" stop
pg_ctl -D "$PG_ROOT/ai" stop
kill $NATS_PID
redis-cli -p $REDIS_PORT shutdown
# Remove temp dirs
rm -rf "$PG_ROOT" "$NATS_DIR" "$REDIS_DIR"
```

---

## Experimental Docker Compose (NOT verified)

> **Status:** Docker daemon was unresponsive during assessment. The configuration below has **not been tested end-to-end**. Review every gap in the table above before attempting.

```bash
# 1. Create required .env files (NOT supplied by repo)
cat > apps/doctors-service/.env <<'EOF'
GOOGLE_MAPS_API_KEY=your_key_here
MAPS_DEFAULT_COUNTRY=US
EOF

cat > apps/pharmacies-service/.env <<'EOF'
GOOGLE_MAPS_API_KEY=your_key_here
MAPS_DEFAULT_COUNTRY=US
SYNC_CONCURRENCY=3
EOF

cat > apps/ai-service/.env <<'EOF'
OPENROUTER_API_KEY=your_key_here
# PORT=3000  # Uncomment to fix Compose port mismatch
EOF

# 2. Remove any conflicting volumes/containers from prior runs
docker compose down -v
docker volume rm outbib-backend_postgres_data 2>/dev/null || true

# 3. Start (will fail on auth/users migrations, NATS, AI port, emergencies absence)
docker compose up --build
```

**Known failures you will hit:**
- Auth/Users: `prisma migrate deploy` never runs → tables missing → startup crash
- NATS: `NATS_DISABLED=true` → no event flow → users profiles not created
- AI: Port 3009 published but container may listen on 3000 (or whatever `.env` sets) → gateway can't reach it
- Emergencies: Service not defined → gateway downstream fails
- Doctors/AI: Runtime `prisma generate` works but no migrations → schema drift

---

## Experimental kind/Kubernetes (NOT verified)

> **Status:** Requires responsive Docker daemon. Not tested during assessment. The script applies a **subset** of `k8s/base/` manifests; inspect dependencies before assuming the cluster will become ready.

```bash
./scripts/dev-up.sh
# If it completes:
curl -H 'Host: outbib.local' http://localhost:18081/health
```

**Diagnostics:**
```bash
kubectl get pods -n outbib
kubectl logs -n outbib deploy/api-gateway
kubectl describe pod -n outbib -l app=api-gateway
```

**Teardown (destructive):**
```bash
./scripts/dev-down.sh  # Deletes the ENTIRE kind cluster named 'outbib'
```

---

## Frontend integration reference (source-level routes only)

The gateway also provides `/health` and `/api/health` (gateway liveness only). Service health routes are not uniform.

| Example gateway route | Purpose | Authentication in inspected service |
| --- | --- | --- |
| `POST /api/auth/register` | Register with email and password | Public; registration does not return tokens |
| `POST /api/auth/login` | Sign in | Public; returns access and refresh tokens |
| `GET /api/users/me` | Read own profile | Bearer JWT |
| `PATCH /api/users/me` | Update own profile | Bearer JWT |
| `GET /api/doctors` | Doctor discovery | **No guard on controller** |
| `POST /api/pharmacies/sync` | Trigger provider synchronization | **No guard; may call external provider** |
| `GET /api/reminders` | List reminders | Bearer JWT |
| `POST /api/ai/chat` | AI chat | Auth optional; may call external provider |

For authenticated requests, use `Authorization: Bearer <token>` — treat tokens as secrets. Gateway route rewriting varies by service; consult service controllers and gateway source for current paths and payloads.

---

## CI/CD and next steps

[The GitHub Actions workflow](.github/workflows/build-and-deploy.yml) defines a matrix that builds and pushes GHCR images and a subsequent deployment job targeting a self-hosted runner. It runs on pushes to `main` or `develop`, version tags, or manual dispatch; image publishing and deployment are external side effects. Review registry permissions, runner access, secrets and target manifests before enabling or invoking it. This workflow has not been validated as part of the local assessment.

### Before any public or real-world use, priorities include:

1. Enforce authorization on all sensitive routes (doctors, pharmacies, emergencies mutations).
2. Secure secrets, CORS, and network exposure (remove dev JWT defaults, restrict origins).
3. Fix event durability: make NATS publication transactional/acknowledged; remove `NATS_DISABLED`.
4. Align Compose and K8s: add missing migration jobs, fix AI port, add emergencies service, supply `.env` templates.
5. Fix Prisma client workspace resolution in Docker builds (avoid runtime generate workarounds).
6. Test migrations and failure recovery (rollback, partial apply, concurrent deploys).
7. Establish realistic end-to-end tests with synthetic data (not gateway-only smoke).
8. Obtain independent privacy, security and clinical review.
9. Investigate and rotate the Maps API key found in git history.

Connecting a frontend or adding more features does not substitute for these steps.

---

## Maintainer

**Bilal Sahili** ([bwanox](https://github.com/bwanox))

**Project:** Outbib – PocketDoc
