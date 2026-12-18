# Synthetic local-only prototype

**Not an emergency-response system. Never use for real emergencies or real patient information.** `POST /Emergency` only stores a synthetic record. It never contacts doctors, dispatchers, SMS providers or any other recipient; its response explicitly says `notificationSent: false`. The server binds `127.0.0.1` and requires explicit `EMERGENCIES_SYNTHETIC_LOCAL=1` and `JWT_SECRET`. Do not expose it or use a shared/production database or key. Loopback is accessible to other local processes. The sample database below has trust authentication and an intentionally known key. The main local launcher owns this service; the gateway forwards `/api/emergencies/Emergency`. The browser emergency guide does not create records or dispatch; its call button is disabled in the synthetic export.

On this machine, with the existing local stack already running, Node dependencies installed and its PostgreSQL listening on port 18080:

```sh
cd /Users/bilalsahili/open-source-prep/outbib-backend
# Once, only if database does not already exist:
$HOME/.local/share/outbib-local-deps/pg/bin/createdb -h 127.0.0.1 -p 18080 -U outbib_local outbib_emergencies
export DATABASE_URL='postgresql://outbib_local@127.0.0.1:18080/outbib_emergencies?schema=public'
./node_modules/.bin/prisma generate --schema apps/emergencies-service/prisma/schema.prisma
./node_modules/.bin/prisma migrate deploy --schema apps/emergencies-service/prisma/schema.prisma
npm run build --workspace emergencies-service
cd apps/emergencies-service
EMERGENCIES_SYNTHETIC_LOCAL=1 JWT_SECRET='synthetic-local-access-secret-not-production' PORT=18088 NODE_OPTIONS='--require=/Users/bilalsahili/open-source-prep/outbib-backend/scripts/local-loopback.cjs' node dist/src/main.js
```

From a second terminal (the checks create synthetic records and leave them in the database):

```sh
cd /Users/bilalsahili/open-source-prep/outbib-backend
node --test apps/emergencies-service/test/*.test.cjs
JWT_SECRET='synthetic-local-access-secret-not-production' NODE_OPTIONS='--require=/Users/bilalsahili/open-source-prep/outbib-backend/scripts/local-loopback.cjs' node apps/emergencies-service/test/local-http.cjs
$HOME/.local/share/outbib-local-deps/pg/bin/psql -h 127.0.0.1 -p 18080 -U outbib_local -d outbib_emergencies -c 'SELECT id,"userId",status,title FROM "Emergency";'
```

The HTTP check signs short-lived synthetic tokens itself. A valid HS256 access token with a nonempty `sub` is required; the subject is the persisted `userId`. Payload needs `type` (existing enum), nonempty `title`, numeric coordinates and optional `message`. Client-supplied IDs, statuses and timestamps are ignored. Successful persistence returns HTTP 201 with the record and the explicit no-notification flag. Invalid input returns 400, absent/invalid tokens 401, database failures are not treated as success. No list, update, cancellation, response workflow, delivery, durable event queue, rate limiting or patient safety assurances are provided. No production authorization model has been validated. The old sample Jest tests are stale and Jest is not installed in this workspace; the independent Node tests use the locally available ts-node.
