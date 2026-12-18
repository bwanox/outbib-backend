# Local full-stack run (synthetic data only)

This starts the real exported Expo web app, API gateway, auth, users, reminders, doctors, pharmacies and synthetic emergencies services, PostgreSQL, NATS JetStream and Redis. It is a local development configuration, **not a clinical, production, multi-user, or public deployment**. All listeners bind `127.0.0.1`; the gateway only permits the local web origin in CORS. A web CSP blocks off-origin network requests. Other local processes can access the loopback services, and PostgreSQL uses trust authentication and known synthetic JWT keys. Do not use real health information, credentials or sensitive data. Do not expose any port, proxy the service publicly, or enter real patient data.

## Start and stop

On this machine, with the existing node_modules and copied local dependencies:

```sh
cd /Users/bilalsahili/open-source-prep/outbib-backend
python3 scripts/local-stack.py
```

Wait for `READY`, then open <http://127.0.0.1:18087>. Register using a synthetic `@example.test` address and a synthetic password. The command runs in the foreground; Ctrl-C cleanly stops only its child processes and its dedicated PostgreSQL cluster. If the running supervisor was launched in the background, `kill -TERM <supervisor-pid>` does the same. Never use broad `pkill` commands. Startup refuses occupied ports; it does not kill their owners. A restart reuses the dedicated data; shutdown does **not** delete records.

It creates missing dedicated databases, runs migrations and insert-only fictional seeds, builds services and exports the real frontend each time. This can take a few minutes. Existing databases are reused, not reset. The frontend is in the adjacent `outbib-frontend` directory. The launcher reads only a small environment allowlist; AI points to 127.0.0.1:1, not an external provider. Doctors are read-only with import disabled; pharmacies disable automatic sync and external provider calls. Existing project source changes are left intact. Static exports and logs accumulate in `~/.local/share/outbib-local-stack`; the isolated PostgreSQL, NATS and Redis data are also there. Do not remove this directory unless the owner explicitly wants to permanently delete its data.

Prerequisites on this machine: Python 3, Node/npm, frontend/backend installed dependencies, `/opt/homebrew/bin/redis-server`, and the copied PostgreSQL 16.10, NATS 2.10.26 and reminder dependencies under `~/.local/share/outbib-local-deps`. The binaries originated from an earlier local proof and are machine-specific, not vendored in the repository. If they are unavailable, install compatible local PostgreSQL and NATS independently, then set `OUTBIB_PG_BIN` (directory containing `initdb`, `pg_ctl`, `createdb`, `psql`), `OUTBIB_NATS` (executable), and optionally `OUTBIB_REDIS` before starting. The existing workspace has reminder dependency symlinks into scratch; the launcher supplies `NODE_PATH=~/.local/share/outbib-local-deps/node_modules` as a fallback. A clean checkout needs a properly installed workspace dependency tree and generated Prisma clients; no dependency installation is performed by the launcher. These instructions do not claim a clean-machine installation test.

## Checks

With the stack running:

```sh
cd /Users/bilalsahili/open-source-prep/outbib-backend
python3 scripts/local-stack-check.py
python3 scripts/local-stack-browser-check.py
node scripts/local-integration-check.cjs
```

These checks create synthetic records and leave them in the dedicated database. The browser check requires Python Playwright and Google Chrome at `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`; it creates an isolated headless browser profile. The API check validates exact-origin CORS, synthetic registration/login, profile persistence, reminder create/list/calendar, unauthorized access and cross-user isolation. The browser check covers sign-up, automatic login, reload, profile, logout/reload, and explicit login. The integration check verifies doctor list/detail and write denial, pharmacy list/detail, and emergency 401/201 with no notification. They do not verify native-app secure storage, all account-switch races, reminder notification delivery, or complete application behavior.

## Limitations

* The doctors directory lists fictional profiles (e.g. Casablanca), and pharmacy city search for Fictionville shows fictional pharmacies. Their data is not for care. Emergency `POST /api/emergencies/Emergency` accepts authenticated synthetic records and returns `notificationSent: false`; no dispatch or notification occurs. The web emergency screen is a guide, not connected to this record-creation endpoint. This launcher's `EXPO_PUBLIC_SYNTHETIC_STACK=1` export disables its call buttons and labels them as disabled. Other builds without that flag may initiate real calls. Never use this demo for actual emergencies. Sign-up social buttons and prototype sections are not proof of implemented flows.
* AI and its model are not started due to machine memory pressure. The gateway points AI to a closed loopback port; `/ai/health` currently returns HTTP 504 with the generic `AI service timeout` message, not a model-readiness indication or medical response. No remote API or heavyweight model is used. See `apps/ai-service/LOCAL_OFFLINE.md` for the separately developed local service and its limitations.
* Reminders are persisted and returned by calendar endpoints, but actual notification delivery is not established by these checks. Some UI appointment features may not create or modify backend reminders; inspect current UI status rather than assuming synchronization.
* The current exported browser bundle was verified to send `POST /api/auth/logout` with the captured refresh token, clear both local tokens, and receive a successful response; replaying that old refresh token then returned 401. This is a normal-path check, not a guarantee when the server is unavailable: local logout proceeds on failure or timeout, so server revocation may not occur. A delayed logout for an earlier session can also revoke a newer login for the **same account**, because the backend clears the account's refresh-token hash without matching the presented token to the current session. Already-issued access tokens are not shown to be revoked by this check.
* The users profile is populated asynchronously through NATS. Registration can succeed even if event publication fails; event publication is not a transactional outbox or acknowledged JetStream publish. Signup's name update is best-effort and can race creation of the profile. The profile endpoint can return a JWT fallback if its projection is missing. This stack reduces that race by starting the users consumer before accepting registrations; it does not fix delivery guarantees.
* CORS and CSP are browser restrictions, not authorization or a firewall. Individual backend services and development credentials remain accessible to local processes. The general gateway default remains permissive unless `CORS_ORIGIN` is set; the launcher sets it to the precise web origin.
