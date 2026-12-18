# Local fictional doctor directory

This is a loopback-only development demo, **not a real medical directory**. The seed profiles, names and addresses are fictional. Do not enter real patient data, expose this service publicly, or use it to find medical care. The service's create, update, claim and import endpoints do not implement authorization; `DOCTORS_READ_ONLY=true` blocks those HTTP mutations for this demo, not a replacement for real auth. `DOCTORS_AUTO_IMPORT_ON_MISS=false` also disables writes and external Maps calls during empty searches. Do not supply a Maps key.

## First-time setup on the existing local stack

The running stack has PostgreSQL on 127.0.0.1:18080. The dedicated database name below must not already refer to another database. The `createdb` command is intentionally not destructive; skip it if the dedicated doctors database already exists. Migrations are for a new/empty doctors database; for an existing schema, inspect and baseline explicitly rather than resetting it. The seed skips existing IDs and does not modify them.

```sh
cd /Users/bilalsahili/open-source-prep/outbib-backend/apps/doctors-service
npm ci --workspaces=false --ignore-scripts --no-audit --no-fund
export DATABASE_URL='postgresql://outbib_local@127.0.0.1:18080/outbib_doctors?schema=public'
/Users/bilalsahili/.local/share/outbib-local-deps/pg/bin/createdb -h 127.0.0.1 -p 18080 -U outbib_local outbib_doctors
npm run prisma:generate
./node_modules/.bin/prisma migrate deploy
node prisma/seed-local.cjs
npm run build
```

Run separately (do not start a second copy on the same port):

```sh
export DATABASE_URL='postgresql://outbib_local@127.0.0.1:18080/outbib_doctors?schema=public'
PORT=18150 DOCTORS_READ_ONLY=true DOCTORS_AUTO_IMPORT_ON_MISS=false \
NODE_OPTIONS='--require=/Users/bilalsahili/open-source-prep/outbib-backend/scripts/local-loopback.cjs' \
node dist/main.js
```

`local-loopback.cjs` binds numeric listeners to loopback; it is not a network firewall. From another shell in the same service directory, run `node test/local-smoke.cjs`, and `npm test -- --runInBand --watchman=false`. The smoke test expects port 18150 and the local seed. It checks health, filters, detail, 404, empty results, and denial of all write routes. The seed deliberately accepts only the dedicated local database URL.

## Gateway / frontend integration

The main local launcher now owns this service and points the gateway at port 18150; do not run a second standalone copy. It creates/reuses the dedicated database, migrates, insert-only seeds, and applies the safe variables above. The service exposes `/doctors` and `/doctors/:id`; the gateway proxies `/api/doctors` to those paths. The frontend sends `city` and `specialty` query parameters; specialties are exact, case-sensitive matches, while city is a case-insensitive substring. Seeded cities are Rabat and Casablanca. This demo does not exercise Maps import, doctor registration/claims, authorization, frontend geolocation or any real directory data.
