# Isolated users-service integration proof

## Scope and results

Run locally with synthetic identities only, separate disposable PostgreSQL 16 databases (`authdb` and `usersdb`), real Prisma migrations, a locally compiled NATS 2.10.26 server with JetStream, and the real gateway, auth service, and users service. All five listeners were bound to 127.0.0.1 on dynamically selected ports; unrelated gateway upstreams pointed to loopback port 1. No Docker, cloud, or real patient data was used.

- `prisma:migrate:deploy` succeeded for both auth-service and users-service, each against its own empty database.
- Gateway `POST /api/auth/register` returned 201. A direct query of usersdb observed exactly one corresponding `UserProfile`; a direct query of authdb observed the matching auth user.
- Gateway `POST /api/auth/login` returned 201; authenticated `GET /api/users/me` returned 200 with the matching user ID, email and role.
- Gateway `PATCH /api/users/me` returned 200 after setting synthetic first and last names. A direct usersdb query confirmed those names; a subsequent gateway `GET /api/users/me` returned them. This distinguishes a persisted profile from the controller's JWT-only fallback. An unauthenticated GET returned 401.
- The four spawned service/NATS processes were stopped, the temporary PostgreSQL cluster stopped, its isolated directory removed, and all five listener ports verified closed.

## Startup defect and regression

After generating the users-service client, its build failed because `@prisma/client` resolved at the workspace root while this service generates its client into `apps/users-service/node_modules/.prisma/client`. The test `node scripts/test_users_prisma_client.js` failed with `Cannot find module '.prisma/client/default'` before changing the users Prisma service to import `.prisma/client`. It passed afterwards and `npm run build --workspace users-service` passed. Auth and gateway builds also passed. This is the same workspace-local client resolution approach already used in the pre-existing auth-service local changes. The users Jest command could not run because Jest was not installed in this local dependency tree.

## Ordering and limitations

The proof starts NATS first, then users-service, and waits for the users HTTP listener before registration. Users-service creates the JetStream stream and durable consumers during module initialization; its listener starts afterward. The auth publisher uses ordinary NATS `publish`, not an acknowledged JetStream publish or transactional outbox, and catches publication errors. Therefore a successful registration does not guarantee the event is durably stored: if registration occurs before the stream exists, while NATS is down, or during a publish failure, the profile can be missing. The controller's fallback can mask a missing profile. The proof polls usersdb to account for asynchronous delivery, rather than assuming registration implies projection completion.

Registration, role and disabled events use separate durable filtered consumers, so this proof does not establish ordering across event types, retries, restart recovery, exactly-once processing, or correctness under concurrent metadata updates. It tests one happy-path registration with NATS ready, not production resilience. No changes to event reliability or ordering were made.

The disposable harness and locally built dependencies are in `/Users/bilalsahili/.hermes/cache/scratch/outbib-pg-proof/`; run `python3 /Users/bilalsahili/.hermes/cache/scratch/outbib-pg-proof/users-integration.py` after building services and generating both Prisma clients. That scratch location is temporary and may be pruned. The harness contains synthetic credentials only and cleans up its own processes and data.
