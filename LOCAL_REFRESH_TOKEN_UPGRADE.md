# Refresh-token rotation: local fix and upgrade impact

## Design

Refresh JWTs have a cryptographically random UUID `jti`, making each issuance distinct even in the same second. The stored value is `sha256-bcrypt-v1:` followed by bcrypt of the base64-encoded SHA-256 digest of the **entire** UTF-8 token. The 44-byte ASCII digest is shorter than bcrypt's 72-byte input limit. Refresh validates the JWT, accepts only this marked hash format, compares the digest and atomically changes the hash only if the previously read hash and status still match. One user has one current refresh session. Existing access JWTs are not revoked by rotation or logout.

## Upgrade and rollback

Unmarked legacy bcrypt hashes are rejected without attempting legacy comparison: they cannot safely prove knowledge of the full token. Affected users must log in again to receive a new-format session. No user records, passwords or other data are deleted or modified by this rejection; successful login replaces that user's old refresh hash. There is no database migration or insecure automatic fallback. Plan and communicate the forced re-login before any rollout. Old access tokens remain valid until expiry unless separately revoked.

Do not run old and new auth-service versions concurrently during a rollout: old versions can still accept insecure legacy hashes and write legacy sessions, while new versions reject those sessions. Coordinate replacement of all instances, and ensure no old instances can handle requests after cutover. A code rollback restores the old vulnerability and cannot verify the new prefixed hashes; require fresh logins and assess how to revoke sessions before rollback. No production rollout has been performed here.

## Reproducible local proof

From the repository root, build with `npm run build --workspace auth-service`, then set `PG_BIN` to a local PostgreSQL bin directory containing `initdb`, `pg_ctl`, and `createdb`, and `TMPDIR` to an appropriate private scratch directory. Run `python3 apps/auth-service/test/run-refresh-postgres.py`. It creates a new loopback-only PostgreSQL cluster and disposable database with synthetic data, applies the auth migration, runs real Prisma/service integration assertions and the entire auth e2e suite, then stops and removes its cluster and verifies the port is closed. It never uses an existing `DATABASE_URL`. The integration output suppresses exception details to avoid accidentally printing tokens. Unit tests: `npm test --workspace auth-service -- --runInBand --watchman=false`.

The integration proof covers distinct rotations with matching first 72 bytes, sequential replay rejection, deterministic concurrent reads followed by one database compare-and-swap winner, logout versus in-flight refresh, and legacy rejection followed by successful re-login. It uses the actual service and Prisma/PostgreSQL, with event publication stubbed; concurrency is at service level, not HTTP. The HTTP auth contract suite uses in-memory persistence; the app e2e test connects to the disposable database. No tokens are printed.

## Remaining limitations

Logout preserves its earlier policy: any valid signed, unexpired refresh JWT for the user can clear the current hash, including a previously rotated JWT. It does not compare the supplied token against the current hash, and it suppresses database errors. Concurrent login ordering and multiple-device session management are unchanged. JWT verification errors may still map to HTTP 500 via the existing exception filter. These are separate from preventing replay through the refresh endpoint.
